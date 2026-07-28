import type { FeedItem, Profile } from '@feedforward/shared';
import { isFeatureEnabled } from '@feedforward/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, Share } from 'react-native';

import { useNetworkStatus } from '@/hooks/use-network-status';
import type { ActionResult } from '@/lib/auth-context';
import { useAuth } from '@/lib/auth-context';
import { mapRpcRowToFeedItem, resolveMediaUrls, type FeedItemRpcRow } from '@/lib/feed-item-mapping';
import { notifyLikeWriteFailed } from '@/lib/notify-like-failed';
import { supabase } from '@/lib/supabase';
import { useFollowAccount } from '@/lib/use-follow';
import { useLikeBookmark } from '@/lib/use-like-bookmark';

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

/**
 * KNOWN TECHNICAL DEBT (recorded during Phase 14, not fixed): toggleBookmark
 * below (and any future action shaped like it) determines its optimistic
 * before/after state by looking the target item up in `items`, which this
 * provider only ever populates from the Home feed — scoped to
 * HOME_FEED_KINDS above. Opportunity and Help Request cards (ListingCard)
 * call this same toggleBookmark for their own Save button, but those two
 * kinds are never fetched into `items` (they're excluded from Home by the
 * same HOME_FEED_KINDS restriction, and are only ever rendered via
 * useProfileFeed's or useSearch's own separate, local item lists — see
 * profile-content-list.tsx / discover.tsx). The result: `items.find(...)`
 * finds nothing, toggleBookmark's early-return fires, and the Save button
 * silently no-ops on every screen an Opportunity/Help Request card can
 * actually appear on. This predates Phase 14 and is not caused by it —
 * discovered while building Offer's own Save button (offer-card.tsx),
 * which deliberately does NOT call this function, precisely to avoid
 * inheriting this bug (see that file's own comment for the workaround).
 * Fixing this properly means making ListingCard's Save button self-
 * contained the same way OfferCard's is — out of scope here by design;
 * left as a pointer for whoever picks this up next.
 */

// Task 13.3 — gates whether suggested accounts uses the new relevance-
// scored get_suggested_accounts RPC. Off by default: with this false,
// loadSuggestedAccounts below runs the exact same unpersonalized query
// it ran before Phase 13 — byte-for-byte unchanged behavior.
const DISCOVERY_V2_ENABLED = isFeatureEnabled('discovery_v2');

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

/** get_opportunity_feed's row shape — the shared FeedItemRpcRow envelope
 * plus the two ranking/pagination fields that are specific to this one
 * RPC (see feed-item-mapping.ts's own comment on why those stay local
 * here rather than joining the shared envelope type). Matches
 * get_opportunity_feed's `returns table` column list exactly. */
type OpportunityFeedRpcRow = FeedItemRpcRow & {
  rank_score: number;
  page_rank: number;
};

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
  // Task 1.1: the single follow/unfollow implementation, also used by
  // use-profile.ts's profile-screen follow/unfollow — see that hook's
  // own comment. followUser below layers this provider's own
  // suggestedAccounts side effect on top of it, the same way
  // use-blocks.ts's useBlockedAccounts() layers list-removal on top of
  // useBlockUser()'s shared unblockUser.
  const { follow: followAccount } = useFollowAccount();
  // Task 4.1: the single like/bookmark write implementation — see that
  // hook's own comment. This provider still owns 100% of the optimistic-
  // update/rollback logic below; the hook only performs the raw writes.
  const { like, unlike, bookmarkPost, unbookmarkPost, bookmarkFeedItem, unbookmarkFeedItem } = useLikeBookmark();
  // F10 — like/bookmark on the Home feed had no offline pre-check at all,
  // unlike every other bookmark implementation in the app (ListingCard,
  // OfferCard). Checked once here rather than per-card, since every card
  // that toggles like/bookmark on this feed already funnels through this
  // one provider's toggleLike/toggleBookmark.
  const { isOnline } = useNetworkStatus();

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
    // discovery_v2 off: exact same unpersonalized query as before Phase
    // 13, unchanged. discovery_v2 on: the relevance-scored RPC (Task
    // 13.3), which also fixes a real gap the direct query never had —
    // already-followed accounts weren't excluded from it.
    if (DISCOVERY_V2_ENABLED) {
      const { data, error: fetchError } = await supabase.rpc('get_suggested_accounts', { p_limit: 10 });
      if (fetchError) {
        console.warn('[feed] failed to load suggested accounts:', fetchError.message);
        return;
      }
      setSuggestedAccounts((data as Profile[] | null) ?? []);
      return;
    }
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
        if (!isOnline) {
          Alert.alert("You're offline", 'Connect to the internet to like this.');
          return { ok: false, error: "You're offline." };
        }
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

        const result = wasLiked ? await unlike(targetId) : await like(targetId);

        if (!result.ok) {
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
          // Optimistic state is already rolled back above; this only adds the
          // missing user feedback the call site would otherwise swallow.
          notifyLikeWriteFailed();
          return result;
        }
        return { ok: true };
      },

      async toggleBookmark(targetId) {
        if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
        if (!isOnline) {
          Alert.alert("You're offline", 'Connect to the internet to save this.');
          return { ok: false, error: "You're offline." };
        }
        const target = items.find((item) => item.id === targetId);
        if (
          !target ||
          (target.kind !== 'post' &&
            target.kind !== 'progress_update' &&
            target.kind !== 'recommendation' &&
            target.kind !== 'opportunity' &&
            target.kind !== 'help_request' &&
            target.kind !== 'offer')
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
                  : kind === 'help_request'
                    ? target.help_request.bookmarked
                    : target.offer.bookmarked;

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
          if (item.kind === 'offer') {
            return { ...item, offer: { ...item.offer, bookmarked } };
          }
          return item;
        }

        setItems((prev) => prev.map((item) => withBookmarked(item, !wasBookmarked)));

        const result =
          kind === 'post'
            ? wasBookmarked
              ? await unbookmarkPost(targetId)
              : await bookmarkPost(targetId)
            : wasBookmarked
              ? await unbookmarkFeedItem(targetId)
              : await bookmarkFeedItem(targetId);

        if (!result.ok) {
          setItems((prev) => prev.map((item) => withBookmarked(item, wasBookmarked)));
          return result;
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
        const result = await followAccount(followeeId);
        if (!result.ok) return result;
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
      followAccount,
      like,
      unlike,
      bookmarkPost,
      unbookmarkPost,
      bookmarkFeedItem,
      unbookmarkFeedItem,
      isOnline,
    ]
  );

  return <FeedContext.Provider value={value}>{children}</FeedContext.Provider>;
}

export function useFeed(): FeedContextValue {
  const ctx = useContext(FeedContext);
  if (!ctx) throw new Error('useFeed must be used within a FeedProvider');
  return ctx;
}
