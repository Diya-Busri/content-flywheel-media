import type { FeedItem } from '@feedforward/shared';
import { useCallback, useEffect, useState } from 'react';

import { subscribeFeedItemDeleted } from '@/lib/feed-item-events';
import { mapRpcRowToFeedItem, resolveMediaUrls, type FeedItemRpcRow } from '@/lib/feed-item-mapping';
import { supabase } from '@/lib/supabase';

const PAGE_SIZE = 20;

function itemId(item: FeedItem): string {
  return item.id;
}

/**
 * Which content history to load. `author` is one profile's own posts
 * (get_profile_feed, cursor by author). `saved` and `cheered` are the
 * caller's own bookmarks / likes (get_saved_feed / get_cheered_feed, scoped
 * to auth.uid(), no author) — the private Saved/Cheered tabs on the owner's
 * own profile. `community` is one community's posts (get_community_feed, cursor
 * by community). All share the same RETURNS TABLE shape, so the fetch, mapping
 * and cursor pagination below are identical bar the RPC call.
 */
export type ProfileFeedSource =
  | { type: 'author'; authorId: string | null }
  | { type: 'saved' }
  | { type: 'cheered' }
  | { type: 'community'; communityId: string | null }
  | { type: 'challenge'; challengeId: string | null };

/**
 * A single content history, reverse-chronological — the profile-screen
 * counterpart to feed-context.tsx's own personalized-feed fetcher. Backed by
 * get_profile_feed / get_saved_feed / get_cheered_feed depending on `source`.
 * Re-fetches from scratch whenever the source changes (navigating between
 * profiles, or switching the owner's Posts/Saved/Cheered tab), not
 * shared/global state.
 */
export function useProfileFeed(source: ProfileFeedSource) {
  // Depend on the discriminant + authorId (primitives) rather than the source
  // object, which the caller rebuilds every render — otherwise fetchPage's
  // identity would churn and the reset effect would loop.
  const sourceType = source.type;
  const authorId = source.type === 'author' ? source.authorId : null;
  const communityId = source.type === 'community' ? source.communityId : null;
  const challengeId = source.type === 'challenge' ? source.challengeId : null;
  // 'author'/'community'/'challenge' need a resolved id before they can fetch;
  // saved/cheered are always ready (they read auth.uid() server-side).
  const enabled =
    source.type === 'author'
      ? authorId !== null
      : source.type === 'community'
        ? communityId !== null
        : source.type === 'challenge'
          ? challengeId !== null
          : true;
  const [items, setItems] = useState<FeedItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSeq, setLastSeq] = useState<number | null>(null);

  const fetchPage = useCallback(async (cursorSeq: number | null) => {
    if (!supabase || !enabled) return { items: [] as FeedItem[], rawCount: 0, lastSeq: null as number | null };
    const { data, error: fetchError } =
      sourceType === 'author'
        ? await supabase.rpc('get_profile_feed', { p_author_id: authorId, p_cursor_seq: cursorSeq, p_limit: PAGE_SIZE })
        : sourceType === 'saved'
          ? await supabase.rpc('get_saved_feed', { p_cursor_seq: cursorSeq, p_limit: PAGE_SIZE })
          : sourceType === 'cheered'
            ? await supabase.rpc('get_cheered_feed', { p_cursor_seq: cursorSeq, p_limit: PAGE_SIZE })
            : sourceType === 'community'
              ? await supabase.rpc('get_community_feed', {
                  p_community_id: communityId,
                  p_cursor_seq: cursorSeq,
                  p_limit: PAGE_SIZE,
                })
              : await supabase.rpc('get_challenge_feed', {
                  p_challenge_id: challengeId,
                  p_cursor_seq: cursorSeq,
                  p_limit: PAGE_SIZE,
                });
    if (fetchError) throw fetchError;
    const rows = (data as FeedItemRpcRow[] | null) ?? [];
    const mapped = rows.map(mapRpcRowToFeedItem).filter((item): item is FeedItem => item !== null);
    const resolved = await resolveMediaUrls(mapped);
    return {
      items: resolved,
      rawCount: rows.length,
      lastSeq: rows.length > 0 ? rows[rows.length - 1].seq : null,
    };
  }, [sourceType, authorId, communityId, challengeId, enabled]);

  // F9.5 — a retry/refresh affordance, matching useProfile's/useCommunity's
  // own refresh: load shape. No isMounted guard (unlike the mount effect
  // below): this only ever runs in response to a still-mounted screen's
  // own action (pull-to-refresh, or a successful delete of one of its
  // own items).
  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setItems([]);
    setHasMore(true);
    setLastSeq(null);
    try {
      const page = await fetchPage(null);
      setItems(page.items);
      setHasMore(page.rawCount === PAGE_SIZE);
      setLastSeq(page.lastSeq);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load.');
    } finally {
      setIsLoading(false);
    }
  }, [fetchPage]);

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
        setError(err instanceof Error ? err.message : 'Could not load.');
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

  // Keep the list in sync when an item is deleted elsewhere (e.g. from the
  // /post detail screen this grid navigates to) — drop it locally rather than
  // refetching the whole page. Subscribed once; the listener uses the state
  // updater form so it needs no dependency on the current items.
  useEffect(
    () =>
      subscribeFeedItemDeleted((deletedId) => {
        setItems((prev) => prev.filter((item) => itemId(item) !== deletedId));
      }),
    []
  );

  return { items, isLoading, isLoadingMore, hasMore, error, loadMore, refresh };
}
