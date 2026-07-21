import type {
  FeedHelpRequest,
  FeedItem,
  FeedItemBase,
  FeedItemKind,
  FeedItemStatus,
  FeedItemVisibility,
  FeedOpportunity,
  FeedPost,
  FeedPostMedia,
  FeedProgressUpdate,
  FeedProgressUpdateMedia,
  FeedRecommendation,
  FeedRecommendationImage,
  GoalStage,
  Profile,
} from '@feedforward/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Share } from 'react-native';

import type { ActionResult } from '@/lib/auth-context';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

const PAGE_SIZE = 20;

/** Phase 9 (Task 9.9): the Home feed is scoped to exactly the two kinds
 * the core-loop hypothesis is about — entertainment (post) and progress
 * (progress_update) — deliberately excluding recommendation/opportunity/
 * help_request from this surface. Creating those kinds still works and
 * the items still exist; they simply aren't fetched here. Discover's own
 * search_feed_items call is untouched by this and still surfaces every
 * kind — this constant only scopes get_opportunity_feed's one call site
 * below, not the RPC itself (see Task 9.8, which added the optional
 * filter without changing its default unfiltered behavior). */
const HOME_FEED_KINDS = ['post', 'progress_update'] as const;

type FeedContextValue = {
  items: FeedItem[];
  /** True only for the very first load — distinct from isRefreshing (pull
   * to refresh) and isLoadingMore (infinite scroll), so the UI can show
   * the right one of skeletons / a refresh spinner / a footer spinner. */
  isLoading: boolean;
  isLoadingMore: boolean;
  isRefreshing: boolean;
  /** False once a page comes back shorter than PAGE_SIZE. */
  hasMore: boolean;
  /** Only set on a genuine load failure — never on "you have no items",
   * which is a legitimate empty `items` array with error = null. Kept
   * distinct so the UI can tell a real error state from an empty feed. */
  error: string | null;
  /** True once a realtime INSERT on posts has been observed since the
   * last successful refresh — drives the "new posts" nudge banner. Never
   * used to render post content directly; see refresh()'s comment. */
  newPostsAvailable: boolean;
  /** Populated only when the first page of the feed comes back empty —
   * a few public accounts to suggest following, so a fresh account isn't
   * dead-ended. */
  suggestedAccounts: Profile[];
  refresh: () => Promise<void>;
  loadMore: () => Promise<void>;
  toggleLike: (itemId: string) => Promise<ActionResult>;
  toggleBookmark: (itemId: string) => Promise<ActionResult>;
  shareItem: (itemId: string) => Promise<void>;
  followUser: (followeeId: string) => Promise<ActionResult>;
};

const FeedContext = createContext<FeedContextValue | null>(null);

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

/** The 'post' kind's jsonb payload shape, as built by get_opportunity_feed's
 * post arm — mirrors get_home_feed's row shape minus the fields already
 * covered by the envelope (id/author/created_at/...). */
type PostPayload = {
  format: FeedPost['format'];
  caption: string | null;
  status: FeedPost['status'];
  like_count: number;
  comment_count: number;
  bookmark_count: number;
  repost_count: number;
  share_count: number;
  liked: boolean;
  bookmarked: boolean;
  /** Raw jsonb_agg — no url/poster_url yet, those are filled in by
   * resolveMediaUrls after this row is mapped. */
  media: Omit<FeedPostMedia, 'url' | 'poster_url'>[] | null;
};

/** The 'progress_update' kind's jsonb payload shape, as built by
 * get_opportunity_feed's progress_update arm. */
type ProgressUpdatePayload = {
  body: string;
  goal_label: string | null;
  stage_from: GoalStage | null;
  stage_to: GoalStage | null;
  bookmarked: boolean;
  comment_count: number;
  media: Omit<FeedProgressUpdateMedia, 'url' | 'poster_url'>[] | null;
};

/** The 'recommendation' kind's jsonb payload shape, as built by
 * get_opportunity_feed's recommendation arm. No `media` array (unlike Post/
 * Progress Update) — a recommendation carries at most one plain image, not
 * an ordered list, so `image` is a single nullable object instead. */
type RecommendationPayload = {
  title: string;
  reason: string;
  link_url: string | null;
  bookmarked: boolean;
  comment_count: number;
  image: Omit<FeedRecommendationImage, 'url'> | null;
};

/** The 'opportunity'/'help_request' kinds' jsonb payload shape, as built by
 * get_opportunity_feed's opportunity/help_request arms. Identical shape for
 * both — see LISTING_KINDS's comment on why the two kinds still get
 * separate FeedItem variants despite this. */
type ListingPayload = {
  title: string;
  description: string;
  link_url: string | null;
  bookmarked: boolean;
  comment_count: number;
};

/** Matches get_opportunity_feed's `returns table` column list exactly. */
type OpportunityFeedRpcRow = {
  id: string;
  kind: FeedItemKind;
  author_id: string;
  status: FeedItemStatus;
  visibility: FeedItemVisibility;
  goal_category: string | null;
  obstacle_tag_slugs: string[] | null;
  intent_slugs: string[] | null;
  skill_tags: string[] | null;
  location_slug: string | null;
  language: string | null;
  seq: number;
  created_at: string;
  updated_at: string;
  author_username: string;
  author_display_name: string | null;
  author_avatar_path: string | null;
  author_is_private: boolean;
  rank_score: number;
  page_rank: number;
  payload: unknown;
};

function mapRpcRowToFeedItem(row: OpportunityFeedRpcRow): FeedItem | null {
  const base: FeedItemBase = {
    id: row.id,
    author: {
      id: row.author_id,
      username: row.author_username,
      display_name: row.author_display_name,
      avatar_path: row.author_avatar_path,
      is_private: row.author_is_private,
    },
    status: row.status,
    visibility: row.visibility,
    goal_category: row.goal_category,
    obstacle_tag_slugs: row.obstacle_tag_slugs ?? [],
    intent_slugs: row.intent_slugs ?? [],
    skill_tags: row.skill_tags ?? [],
    location_slug: row.location_slug,
    language: row.language,
    seq: row.seq,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };

  switch (row.kind) {
    case 'post': {
      const payload = row.payload as PostPayload;
      const post: FeedPost = {
        id: row.id,
        author_id: row.author_id,
        format: payload.format,
        caption: payload.caption,
        status: payload.status,
        like_count: payload.like_count,
        comment_count: payload.comment_count,
        bookmark_count: payload.bookmark_count,
        repost_count: payload.repost_count,
        share_count: payload.share_count,
        seq: row.seq,
        created_at: row.created_at,
        updated_at: row.updated_at,
        liked: payload.liked,
        bookmarked: payload.bookmarked,
        media: (payload.media ?? []).map((item) => ({ ...item, url: null, poster_url: null })),
        author: base.author,
      };
      return { ...base, kind: 'post', post };
    }
    case 'progress_update': {
      const payload = row.payload as ProgressUpdatePayload;
      const progress_update: FeedProgressUpdate = {
        id: row.id,
        author_id: row.author_id,
        author: base.author,
        goal_label: payload.goal_label,
        stage_from: payload.stage_from,
        stage_to: payload.stage_to,
        body: payload.body,
        bookmarked: payload.bookmarked,
        comment_count: payload.comment_count,
        media: (payload.media ?? []).map((item) => ({ ...item, url: null, poster_url: null })),
        created_at: row.created_at,
      };
      return { ...base, kind: 'progress_update', progress_update };
    }
    case 'recommendation': {
      const payload = row.payload as RecommendationPayload;
      const recommendation: FeedRecommendation = {
        id: row.id,
        author_id: row.author_id,
        author: base.author,
        title: payload.title,
        reason: payload.reason,
        link_url: payload.link_url,
        goal_category: row.goal_category as FeedRecommendation['goal_category'],
        image: payload.image ? { ...payload.image, url: null } : null,
        bookmarked: payload.bookmarked,
        comment_count: payload.comment_count,
        created_at: row.created_at,
      };
      return { ...base, kind: 'recommendation', recommendation };
    }
    case 'opportunity': {
      const payload = row.payload as ListingPayload;
      const opportunity: FeedOpportunity = {
        id: row.id,
        author_id: row.author_id,
        author: base.author,
        title: payload.title,
        description: payload.description,
        link_url: payload.link_url,
        bookmarked: payload.bookmarked,
        comment_count: payload.comment_count,
        created_at: row.created_at,
      };
      return { ...base, kind: 'opportunity', opportunity };
    }
    case 'help_request': {
      const payload = row.payload as ListingPayload;
      const help_request: FeedHelpRequest = {
        id: row.id,
        author_id: row.author_id,
        author: base.author,
        title: payload.title,
        description: payload.description,
        link_url: payload.link_url,
        bookmarked: payload.bookmarked,
        comment_count: payload.comment_count,
        created_at: row.created_at,
      };
      return { ...base, kind: 'help_request', help_request };
    }
    default:
      // Kinds beyond post/progress_update don't have a client-side variant
      // yet — see the Opportunity Feed architecture plan's phased rollout.
      // Skipping unknown kinds rather than throwing keeps this forward-
      // compatible if the RPC ever returns a kind this build of the
      // client doesn't know how to render yet.
      console.warn(`[feed] skipping feed item of unhandled kind: ${row.kind}`);
      return null;
  }
}

// Both post-media and progress-media are private buckets (see each
// storage migration's comment on why), so a raw storage_path/poster_path
// is never directly loadable — every page's media is resolved to
// short-lived signed URLs right after fetching, one batched call per
// bucket rather than one per image. 1 hour is long enough for a normal
// scroll session and short enough to bound exposure if a URL is ever
// captured somewhere it shouldn't be (logs, screenshots).
const SIGNED_URL_EXPIRY_SECONDS = 60 * 60;

async function signUrlsForBucket(bucket: string, paths: Set<string>): Promise<Map<string, string>> {
  const urlByPath = new Map<string, string>();
  if (!supabase || paths.size === 0) return urlByPath;
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrls(Array.from(paths), SIGNED_URL_EXPIRY_SECONDS);
  if (error) {
    console.warn(`[feed] failed to sign media URLs for ${bucket}:`, error.message);
    return urlByPath;
  }
  for (const entry of data ?? []) {
    if (entry.path && entry.signedUrl) urlByPath.set(entry.path, entry.signedUrl);
  }
  return urlByPath;
}

function resolveOne<T extends { storage_path: string; poster_path: string | null }>(
  media: T,
  urlByPath: Map<string, string>
): T & { url: string | null; poster_url: string | null } {
  return {
    ...media,
    url: urlByPath.get(media.storage_path) ?? null,
    poster_url: media.poster_path ? (urlByPath.get(media.poster_path) ?? null) : null,
  };
}

/** A recommendation's image has no poster_path (no video variant), so it
 * can't satisfy resolveOne's generic constraint — this is the one-off
 * equivalent for a single, plain image field instead of a media array. */
function resolveImage(
  image: Omit<FeedRecommendationImage, 'url'> | null,
  urlByPath: Map<string, string>
): FeedRecommendationImage | null {
  if (!image) return null;
  return { ...image, url: urlByPath.get(image.storage_path) ?? null };
}

async function resolveMediaUrls(items: FeedItem[]): Promise<FeedItem[]> {
  if (!supabase) return items;
  const postPaths = new Set<string>();
  const progressPaths = new Set<string>();
  const recommendationPaths = new Set<string>();
  for (const item of items) {
    if (item.kind === 'post') {
      for (const media of item.post.media) {
        postPaths.add(media.storage_path);
        if (media.poster_path) postPaths.add(media.poster_path);
      }
    } else if (item.kind === 'progress_update') {
      for (const media of item.progress_update.media) {
        progressPaths.add(media.storage_path);
        if (media.poster_path) progressPaths.add(media.poster_path);
      }
    } else if (item.kind === 'recommendation') {
      if (item.recommendation.image) recommendationPaths.add(item.recommendation.image.storage_path);
    }
  }
  if (postPaths.size === 0 && progressPaths.size === 0 && recommendationPaths.size === 0) return items;

  const [postUrlByPath, progressUrlByPath, recommendationUrlByPath] = await Promise.all([
    signUrlsForBucket('post-media', postPaths),
    signUrlsForBucket('progress-media', progressPaths),
    signUrlsForBucket('recommendation-media', recommendationPaths),
  ]);

  return items.map((item) => {
    if (item.kind === 'post') {
      return { ...item, post: { ...item.post, media: item.post.media.map((media) => resolveOne(media, postUrlByPath)) } };
    }
    if (item.kind === 'progress_update') {
      return {
        ...item,
        progress_update: {
          ...item.progress_update,
          media: item.progress_update.media.map((media) => resolveOne(media, progressUrlByPath)),
        },
      };
    }
    if (item.kind === 'recommendation') {
      return {
        ...item,
        recommendation: {
          ...item.recommendation,
          image: resolveImage(item.recommendation.image, recommendationUrlByPath),
        },
      };
    }
    return item;
  });
}

type FeedPage = {
  items: FeedItem[];
  /** Raw row count returned by the RPC, before filtering out any unknown
   * kinds — what hasMore should be judged against, since a page that came
   * back full server-side may still map to fewer rendered items. */
  rawCount: number;
  /** The last raw row's page_rank, to pass as the next call's
   * p_cursor_page_rank. Null once a page comes back empty. Unlike
   * get_home_feed's (created_at, seq) cursor, page_rank is an artifact of
   * one ranked query execution, not a stable property of any item — it is
   * tracked as its own piece of provider state below, never read back off
   * an item in `items`. */
  lastPageRank: number | null;
};

async function fetchFeedPage(cursorPageRank: number | null): Promise<FeedPage> {
  if (!supabase) return { items: [], rawCount: 0, lastPageRank: null };
  const { data, error } = await supabase.rpc('get_opportunity_feed', {
    p_cursor_page_rank: cursorPageRank,
    p_limit: PAGE_SIZE,
    p_kinds: HOME_FEED_KINDS,
  });
  if (error) throw error;
  const rows = (data as OpportunityFeedRpcRow[] | null) ?? [];
  const items = await resolveMediaUrls(
    rows.map(mapRpcRowToFeedItem).filter((item): item is FeedItem => item !== null)
  );
  return {
    items,
    rawCount: rows.length,
    lastPageRank: rows.length > 0 ? rows[rows.length - 1].page_rank : null,
  };
}

/** A feed item's id is always its feed_items envelope id — for 'post' this
 * equals the post's own id, since feed_items reuses posts.id directly. */
function itemId(item: FeedItem): string {
  return item.id;
}

export function FeedProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const [items, setItems] = useState<FeedItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newPostsAvailable, setNewPostsAvailable] = useState(false);
  const [suggestedAccounts, setSuggestedAccounts] = useState<Profile[]>([]);
  // The cursor for loadMore(), tracked separately from `items` — see
  // FeedPage's comment on why page_rank can't be read back off an item.
  const [lastPageRank, setLastPageRank] = useState<number | null>(null);

  const loadSuggestedAccounts = useCallback(async () => {
    if (!supabase || !userId) return;
    const { data, error: fetchError } = await supabase
      .from('profiles_public')
      .select('*')
      .neq('id', userId)
      .eq('is_private', false)
      .limit(10);
    if (fetchError) {
      console.warn('[feed] failed to load suggested accounts:', fetchError.message);
      return;
    }
    setSuggestedAccounts((data as Profile[] | null) ?? []);
  }, [userId]);

  // Initial load, keyed on userId. Unlike goal-context.tsx's per-resource
  // fetchers, a feed-load failure is NOT swallowed into an empty array —
  // an empty `items` array must mean "genuinely no items" so the empty
  // state and a real error state never look identical to the UI. Loading/
  // error state is set inside the first .then(), not synchronously in the
  // effect body, matching goal-context.tsx's pattern of only calling
  // setState from inside a promise callback.
  useEffect(() => {
    let isMounted = true;

    const emptyPage: FeedPage = { items: [], rawCount: 0, lastPageRank: null };

    Promise.resolve()
      .then(() => {
        setIsLoading(true);
        setError(null);
        return userId ? fetchFeedPage(null) : Promise.resolve(emptyPage);
      })
      .then((page) => {
        if (!isMounted) return;
        setItems(page.items);
        setHasMore(page.rawCount === PAGE_SIZE);
        setLastPageRank(page.lastPageRank);
        setIsLoading(false);
        if (page.items.length === 0) {
          loadSuggestedAccounts();
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        setError(friendlyError(err, 'Could not load your feed.'));
        setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [userId, loadSuggestedAccounts]);

  // Realtime nudge only — never a source of truth for what to render, since
  // postgres_changes respects posts' row-level RLS (broader than "followed
  // only"). See the migration's comment on why the client always re-derives
  // the actual feed via get_opportunity_feed instead of trusting this
  // payload. Only 'posts' is in the realtime publication today — future
  // kinds get their own nudge subscription when they ship.
  useEffect(() => {
    if (!supabase || !userId) return;
    const channel = supabase
      .channel('posts-feed-nudge')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'posts' }, () => {
        setNewPostsAvailable(true);
      })
      .subscribe();
    return () => {
      supabase?.removeChannel(channel);
    };
  }, [userId]);

  const value = useMemo<FeedContextValue>(
    () => ({
      items,
      isLoading,
      isLoadingMore,
      isRefreshing,
      hasMore,
      error,
      newPostsAvailable,
      suggestedAccounts,

      async refresh() {
        setIsRefreshing(true);
        setError(null);
        try {
          const page = await fetchFeedPage(null);
          setItems((prev) => {
            const freshIds = new Set(page.items.map(itemId));
            const firstExistingIndex = prev.findIndex((item) => freshIds.has(itemId(item)));
            const tail = firstExistingIndex === -1 ? prev : prev.slice(firstExistingIndex);
            const tailWithoutDupes = tail.filter((item) => !freshIds.has(itemId(item)));
            return [...page.items, ...tailWithoutDupes];
          });
          // The fresh page starts its own page_rank numbering from 1 — see
          // FeedPage's comment. A subsequent loadMore() continues from
          // this fetch's cursor, not from anything in the merged tail
          // above (those items are display-only leftovers from a
          // previous, now-stale ranking).
          setLastPageRank(page.lastPageRank);
          setHasMore(true);
          setNewPostsAvailable(false);
          if (page.items.length === 0) {
            await loadSuggestedAccounts();
          }
        } catch (err) {
          setError(friendlyError(err, 'Could not refresh your feed.'));
        } finally {
          setIsRefreshing(false);
        }
      },

      async loadMore() {
        if (isLoadingMore || !hasMore || items.length === 0) return;
        setIsLoadingMore(true);
        setError(null);
        try {
          const page = await fetchFeedPage(lastPageRank);
          // Dedupe against everything already shown — a page_rank cursor
          // is only valid relative to the ranking snapshot it came from,
          // so if the underlying ranking shifted since the last fetch (see
          // FeedPage's comment), the new page could otherwise overlap with
          // items already on screen from an earlier snapshot.
          setItems((prev) => {
            const existingIds = new Set(prev.map(itemId));
            return [...prev, ...page.items.filter((item) => !existingIds.has(itemId(item)))];
          });
          setHasMore(page.rawCount === PAGE_SIZE);
          setLastPageRank(page.lastPageRank ?? lastPageRank);
        } catch (err) {
          // Existing items stay visible — a failed next page never
          // discards a successful current one.
          setError(friendlyError(err, 'Could not load more posts.'));
        } finally {
          setIsLoadingMore(false);
        }
      },

      async toggleLike(targetId) {
        if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
        const target = items.find((item) => item.id === targetId);
        if (!target || target.kind !== 'post') return { ok: false, error: 'Post not found.' };
        const wasLiked = target.post.liked;

        setItems((prev) =>
          prev.map((item) =>
            item.id === targetId && item.kind === 'post'
              ? {
                  ...item,
                  post: {
                    ...item.post,
                    liked: !wasLiked,
                    like_count: item.post.like_count + (wasLiked ? -1 : 1),
                  },
                }
              : item
          )
        );

        const { error: mutationError } = wasLiked
          ? await supabase.from('likes').delete().eq('post_id', targetId).eq('user_id', userId)
          : await supabase.from('likes').insert({ post_id: targetId, user_id: userId });

        if (mutationError) {
          setItems((prev) =>
            prev.map((item) =>
              item.id === targetId && item.kind === 'post'
                ? {
                    ...item,
                    post: {
                      ...item.post,
                      liked: wasLiked,
                      like_count: item.post.like_count + (wasLiked ? 1 : -1),
                    },
                  }
                : item
            )
          );
          return { ok: false, error: friendlyError(mutationError, 'Could not update like.') };
        }
        return { ok: true };
      },

      async toggleBookmark(targetId) {
        if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
        const target = items.find((item) => item.id === targetId);
        if (
          !target ||
          (target.kind !== 'post' &&
            target.kind !== 'progress_update' &&
            target.kind !== 'recommendation' &&
            target.kind !== 'opportunity' &&
            target.kind !== 'help_request')
        ) {
          return { ok: false, error: 'This item cannot be bookmarked.' };
        }
        const kind = target.kind;
        const wasBookmarked =
          kind === 'post'
            ? target.post.bookmarked
            : kind === 'progress_update'
              ? target.progress_update.bookmarked
              : kind === 'recommendation'
                ? target.recommendation.bookmarked
                : kind === 'opportunity'
                  ? target.opportunity.bookmarked
                  : target.help_request.bookmarked;

        // Progress updates, recommendations, opportunities and help
        // requests have no bookmark_count field at all (never displayed
        // anywhere) — only posts adjust a count here.
        function withBookmarked(item: FeedItem, bookmarked: boolean): FeedItem {
          if (item.id !== targetId) return item;
          if (item.kind === 'post') {
            return {
              ...item,
              post: { ...item.post, bookmarked, bookmark_count: item.post.bookmark_count + (bookmarked ? 1 : -1) },
            };
          }
          if (item.kind === 'progress_update') {
            return { ...item, progress_update: { ...item.progress_update, bookmarked } };
          }
          if (item.kind === 'recommendation') {
            return { ...item, recommendation: { ...item.recommendation, bookmarked } };
          }
          if (item.kind === 'opportunity') {
            return { ...item, opportunity: { ...item.opportunity, bookmarked } };
          }
          if (item.kind === 'help_request') {
            return { ...item, help_request: { ...item.help_request, bookmarked } };
          }
          return item;
        }

        setItems((prev) => prev.map((item) => withBookmarked(item, !wasBookmarked)));

        const mutation =
          kind === 'post'
            ? wasBookmarked
              ? supabase.from('bookmarks').delete().eq('post_id', targetId).eq('user_id', userId)
              : supabase.from('bookmarks').insert({ post_id: targetId, user_id: userId })
            : wasBookmarked
              ? supabase.from('feed_item_bookmarks').delete().eq('feed_item_id', targetId).eq('user_id', userId)
              : supabase.from('feed_item_bookmarks').insert({ feed_item_id: targetId, user_id: userId });
        const { error: mutationError } = await mutation;

        if (mutationError) {
          setItems((prev) => prev.map((item) => withBookmarked(item, wasBookmarked)));
          return { ok: false, error: friendlyError(mutationError, 'Could not update bookmark.') };
        }
        return { ok: true };
      },

      async shareItem(targetId) {
        const target = items.find((item) => item.id === targetId);
        if (!target || target.kind !== 'post') return;
        try {
          await Share.share({ message: 'Check out this post on Zolop' });
        } catch {
          // Share.share rejects if the user dismisses the share sheet —
          // not a real error, nothing to surface.
          return;
        }
        if (!supabase) return;
        const { error: rpcError } = await supabase.rpc('increment_share_count', { p_post_id: targetId });
        if (rpcError) {
          console.warn('[feed] failed to record share:', rpcError.message);
          return;
        }
        setItems((prev) =>
          prev.map((item) =>
            item.id === targetId && item.kind === 'post'
              ? { ...item, post: { ...item.post, share_count: item.post.share_count + 1 } }
              : item
          )
        );
      },

      async followUser(followeeId) {
        if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
        const { error: mutationError } = await supabase
          .from('follows')
          .insert({ follower_id: userId, followee_id: followeeId });
        if (mutationError) return { ok: false, error: friendlyError(mutationError, 'Could not follow this account.') };
        setSuggestedAccounts((prev) => prev.filter((a) => a.id !== followeeId));
        return { ok: true };
      },
    }),
    [
      items,
      isLoading,
      isLoadingMore,
      isRefreshing,
      hasMore,
      error,
      newPostsAvailable,
      suggestedAccounts,
      userId,
      loadSuggestedAccounts,
      lastPageRank,
    ]
  );

  return <FeedContext.Provider value={value}>{children}</FeedContext.Provider>;
}

export function useFeed(): FeedContextValue {
  const ctx = useContext(FeedContext);
  if (!ctx) throw new Error('useFeed must be used within a FeedProvider');
  return ctx;
}
