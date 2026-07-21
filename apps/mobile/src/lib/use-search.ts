import type { FeedItem, Profile } from '@feedforward/shared';
import { useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

import { mapRpcRowToFeedItem, resolveMediaUrls, type ProfileFeedRpcRow } from '@/lib/use-profile-feed';

const DEBOUNCE_MS = 300;
const RESULT_LIMIT = 20;

/**
 * Basic search: people + feed content, first page only, no ranking beyond
 * what search_users/search_feed_items already do server-side (username
 * order / recency). Debounced client-side so typing doesn't fire a
 * request per keystroke; both RPCs run in parallel per search.
 */
export function useSearch() {
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<Profile[]>([]);
  const [content, setContent] = useState<FeedItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    let isCancelled = false;

    if (!supabase || trimmed.length === 0) {
      // Deferred a microtask, not called synchronously in the effect body
      // — matches feed-context.tsx's own established pattern.
      Promise.resolve().then(() => {
        if (isCancelled) return;
        setPeople([]);
        setContent([]);
        setError(null);
        setHasSearched(false);
      });
      return () => {
        isCancelled = true;
      };
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      setError(null);
      try {
        const [peopleResult, contentResult] = await Promise.all([
          supabase!.rpc('search_users', { p_query: trimmed, p_limit: RESULT_LIMIT }),
          supabase!.rpc('search_feed_items', { p_query: trimmed, p_limit: RESULT_LIMIT }),
        ]);
        if (isCancelled) return;
        if (peopleResult.error) throw peopleResult.error;
        if (contentResult.error) throw contentResult.error;

        setPeople((peopleResult.data as Profile[] | null) ?? []);
        const rows = (contentResult.data as ProfileFeedRpcRow[] | null) ?? [];
        const mapped = rows.map(mapRpcRowToFeedItem).filter((item): item is FeedItem => item !== null);
        setContent(await resolveMediaUrls(mapped));
        setHasSearched(true);
      } catch (err) {
        if (isCancelled) return;
        setError(err instanceof Error ? err.message : 'Search failed.');
      } finally {
        if (!isCancelled) setIsSearching(false);
      }
    }, DEBOUNCE_MS);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  return { query, setQuery, people, content, isSearching, error, hasSearched };
}
