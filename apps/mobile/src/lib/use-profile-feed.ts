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
} from '@feedforward/shared';
import { useCallback, useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

const PAGE_SIZE = 20;

/**
 * Deliberately independent of feed-context.tsx's own row-mapping — see
 * the Phase 1 plan's scope boundary: this phase must not touch or export
 * from feed-context.tsx, so a profile's content history gets its own
 * small copy of the same mapping shape rather than a shared import. The
 * two will drift only if a future kind changes its payload shape, at
 * which point both call sites need the same edit anyway — an accepted
 * cost for keeping the existing feed's own code untouched here.
 */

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
  media: Omit<FeedPostMedia, 'url' | 'poster_url'>[] | null;
};

type ProgressUpdatePayload = {
  body: string;
  goal_label: string | null;
  stage_from: GoalStage | null;
  stage_to: GoalStage | null;
  bookmarked: boolean;
  comment_count: number;
  media: Omit<FeedProgressUpdateMedia, 'url' | 'poster_url'>[] | null;
};

type RecommendationPayload = {
  title: string;
  reason: string;
  link_url: string | null;
  bookmarked: boolean;
  comment_count: number;
  image: Omit<FeedRecommendationImage, 'url'> | null;
};

type ListingPayload = {
  title: string;
  description: string;
  link_url: string | null;
  bookmarked: boolean;
  comment_count: number;
};

/** Exported for reuse by use-search.ts — search_feed_items returns the
 * exact same row shape as get_profile_feed, so both call sites share this
 * mapping rather than each carrying their own copy. This is distinct from
 * the earlier decision not to touch feed-context.tsx: both files here are
 * new to this phase, so sharing between them isn't a change to any
 * pre-existing feed code. */
export type ProfileFeedRpcRow = {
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
  payload: unknown;
};

export function mapRpcRowToFeedItem(row: ProfileFeedRpcRow): FeedItem | null {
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
      console.warn(`[profile-feed] skipping feed item of unhandled kind: ${row.kind}`);
      return null;
  }
}

const SIGNED_URL_EXPIRY_SECONDS = 60 * 60;

async function signUrlsForBucket(bucket: string, paths: Set<string>): Promise<Map<string, string>> {
  const urlByPath = new Map<string, string>();
  if (!supabase || paths.size === 0) return urlByPath;
  const { data, error } = await supabase.storage.from(bucket).createSignedUrls(Array.from(paths), SIGNED_URL_EXPIRY_SECONDS);
  if (error) {
    console.warn(`[profile-feed] failed to sign media URLs for ${bucket}:`, error.message);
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

function resolveImage(
  image: Omit<FeedRecommendationImage, 'url'> | null,
  urlByPath: Map<string, string>
): FeedRecommendationImage | null {
  if (!image) return null;
  return { ...image, url: urlByPath.get(image.storage_path) ?? null };
}

export async function resolveMediaUrls(items: FeedItem[]): Promise<FeedItem[]> {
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
        recommendation: { ...item.recommendation, image: resolveImage(item.recommendation.image, recommendationUrlByPath) },
      };
    }
    return item;
  });
}

function itemId(item: FeedItem): string {
  return item.id;
}

/**
 * A single author's content history, reverse-chronological — the
 * profile-screen counterpart to feed-context.tsx's own personalized-feed
 * fetcher, backed by get_profile_feed() instead of get_opportunity_feed().
 * Re-fetches from scratch whenever authorId changes (navigating between
 * profiles), not shared/global state.
 */
export function useProfileFeed(authorId: string | null) {
  const [items, setItems] = useState<FeedItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSeq, setLastSeq] = useState<number | null>(null);

  const fetchPage = useCallback(async (cursorSeq: number | null) => {
    if (!supabase || !authorId) return { items: [] as FeedItem[], rawCount: 0, lastSeq: null as number | null };
    const { data, error: fetchError } = await supabase.rpc('get_profile_feed', {
      p_author_id: authorId,
      p_cursor_seq: cursorSeq,
      p_limit: PAGE_SIZE,
    });
    if (fetchError) throw fetchError;
    const rows = (data as ProfileFeedRpcRow[] | null) ?? [];
    const mapped = rows.map(mapRpcRowToFeedItem).filter((item): item is FeedItem => item !== null);
    const resolved = await resolveMediaUrls(mapped);
    return {
      items: resolved,
      rawCount: rows.length,
      lastSeq: rows.length > 0 ? rows[rows.length - 1].seq : null,
    };
  }, [authorId]);

  useEffect(() => {
    let isMounted = true;

    // Deferred a microtask, not called synchronously in the effect body —
    // matches feed-context.tsx's own established pattern.
    Promise.resolve()
      .then(() => {
        setIsLoading(true);
        setError(null);
        setItems([]);
        setHasMore(true);
        setLastSeq(null);
        return fetchPage(null);
      })
      .then((page) => {
        if (!isMounted) return;
        setItems(page.items);
        setHasMore(page.rawCount === PAGE_SIZE);
        setLastSeq(page.lastSeq);
        setIsLoading(false);
      })
      .catch((err) => {
        if (!isMounted) return;
        setError(err instanceof Error ? err.message : 'Could not load this profile’s posts.');
        setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [fetchPage]);

  const loadMore = useCallback(async () => {
    if (isLoadingMore || !hasMore || items.length === 0) return;
    setIsLoadingMore(true);
    setError(null);
    try {
      const page = await fetchPage(lastSeq);
      setItems((prev) => {
        const existingIds = new Set(prev.map(itemId));
        return [...prev, ...page.items.filter((item) => !existingIds.has(itemId(item)))];
      });
      setHasMore(page.rawCount === PAGE_SIZE);
      setLastSeq(page.lastSeq ?? lastSeq);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load more.');
    } finally {
      setIsLoadingMore(false);
    }
  }, [fetchPage, hasMore, isLoadingMore, items.length, lastSeq]);

  return { items, isLoading, isLoadingMore, hasMore, error, loadMore };
}
