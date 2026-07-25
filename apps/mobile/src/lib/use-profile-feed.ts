import type { FeedItem } from '@feedforward/shared';
import { useCallback, useEffect, useState } from 'react';

import { mapRpcRowToFeedItem, resolveMediaUrls, type FeedItemRpcRow } from '@/lib/feed-item-mapping';
import { supabase } from '@/lib/supabase';

const PAGE_SIZE = 20;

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
    const rows = (data as FeedItemRpcRow[] | null) ?? [];
    const mapped = rows.map(mapRpcRowToFeedItem).filter((item): item is FeedItem => item !== null);
    const resolved = await resolveMediaUrls(mapped);
    return {
      items: resolved,
      rawCount: rows.length,
      lastSeq: rows.length > 0 ? rows[rows.length - 1].seq : null,
    };
  }, [authorId]);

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
      setError(err instanceof Error ? err.message : 'Could not load this profile’s posts.');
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

  return { items, isLoading, isLoadingMore, hasMore, error, loadMore, refresh };
}
