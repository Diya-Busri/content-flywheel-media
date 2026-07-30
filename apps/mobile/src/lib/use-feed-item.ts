import type { FeedItem } from '@feedforward/shared';
import { useEffect, useState } from 'react';

import { mapRpcRowToFeedItem, resolveMediaUrls, type FeedItemRpcRow } from '@/lib/feed-item-mapping';
import { supabase } from '@/lib/supabase';

/**
 * A single feed item by id, via get_feed_item — the fetch fallback for the
 * post-detail screen when its in-memory hand-off is empty (a reload, a cold
 * deep-link, or a notification). `enabled` lets the caller skip the fetch
 * entirely when it already holds the item, so the fast path stays fetch-free.
 * Maps and resolves media exactly like useProfileFeed, on the same RPC shape.
 */
export function useFeedItem(id: string | null, enabled: boolean) {
  const [item, setItem] = useState<FeedItem | null>(null);
  const [isLoading, setIsLoading] = useState(enabled && id !== null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !id || !supabase) {
      setIsLoading(false);
      return;
    }
    const client = supabase;
    let isMounted = true;
    setIsLoading(true);
    setError(null);

    Promise.resolve()
      .then(async () => {
        const { data, error: fetchError } = await client.rpc('get_feed_item', { p_feed_item_id: id });
        if (fetchError) throw fetchError;
        const rows = (data as FeedItemRpcRow[] | null) ?? [];
        const mapped = rows.map(mapRpcRowToFeedItem).filter((row): row is FeedItem => row !== null);
        const resolved = await resolveMediaUrls(mapped);
        return resolved[0] ?? null;
      })
      .then((result) => {
        if (!isMounted) return;
        setItem(result);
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
  }, [id, enabled]);

  return { item, isLoading, error };
}
