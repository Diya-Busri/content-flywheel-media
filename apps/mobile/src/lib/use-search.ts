import type { CommunitySearchResult, FeedItem, Profile } from '@feedforward/shared';
import { isFeatureEnabled } from '@feedforward/shared';
import { useCallback, useEffect, useRef, useState } from 'react';

import { mapRpcRowToFeedItem, resolveMediaUrls, type FeedItemRpcRow } from '@/lib/feed-item-mapping';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { supabase } from '@/lib/supabase';

const DEBOUNCE_MS = 300;
const RESULT_LIMIT = 20;
const DISCOVERY_V2_ENABLED = isFeatureEnabled('discovery_v2');

/** F10 (Launch Blocker 1) — the five kinds that are never fetched into
 * Home (feed-context.tsx deliberately scopes Home to ['post',
 * 'progress_update'] only, per Phase 9's own core-loop framing) and,
 * before this, had no passive discovery surface at all — reachable only
 * by an exact-match search or landing directly on the author's profile.
 * HOME_FEED_KINDS itself is untouched by this; this is a second,
 * independent kind list for a second, independent query. */
const BROWSE_KINDS = ['recommendation', 'opportunity', 'help_request', 'poll', 'offer'] as const;
const BROWSE_LIMIT = 20;

/** get_opportunity_feed's row shape — same envelope used for browsing as
 * for Home (feed-context.tsx), minus the pagination cursor this one-shot
 * browse list has no need to track. */
type OpportunityFeedRpcRow = FeedItemRpcRow & { rank_score: number; page_rank: number };

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

/**
 * Basic search: people + feed content, first page only, no ranking beyond
 * what search_users/search_feed_items already do server-side (username
 * order / recency; search_feed_items already includes poll results,
 * unchanged by Phase 13). Debounced client-side so typing doesn't fire a
 * request per keystroke; RPCs run in parallel per search.
 *
 * communities (Task 13.2) is fetched only when discovery_v2 is enabled —
 * with it off, this hook's behavior is byte-for-byte what it was before
 * Phase 13, matching this codebase's own "flags gate client behavior
 * only" convention. search_communities itself is unconditional server-
 * side; this is purely whether the client asks for it.
 *
 * Frontend audit F2 (Year 1.5) additions:
 *
 * `retry()` bumps `retryToken`, included in the fetch effect's own
 * dependency array alongside `query` — re-runs the identical trimmed
 * query without the caller needing to change it.
 *
 * `isOnline` (this hook's own `useNetworkStatus()` call, not the
 * caller's — mirrors this file's own established "own what only this
 * hook needs" posture) is read through a ref, not a dependency, on
 * purpose: the approved design explicitly requires that reconnecting
 * never re-fires a search automatically — only `retry()` or a new query
 * does. A ref lets the fetch effect see the *current* online status at
 * the moment it actually runs (gated by query/retryToken only) without
 * `isOnline` itself being able to retrigger that effect. When the ref
 * reads false at fetch time, every RPC call is skipped entirely — no
 * request is ever attempted while offline, not merely hidden by the UI —
 * and none of `people`/`content`/`communities`/`error`/`hasSearched` are
 * touched, so whatever was on screen before going offline is preserved
 * untouched underneath the caller's own offline UI.
 */
export function useSearch() {
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<Profile[]>([]);
  const [content, setContent] = useState<FeedItem[]>([]);
  const [communities, setCommunities] = useState<CommunitySearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [retryToken, setRetryToken] = useState(0);

  // F10 (Launch Blocker 1) — the pre-query browse list. Entirely
  // independent state/effect from the query-driven search above: it
  // never reads or writes `query`/`people`/`content`/`communities`, so
  // search's own behavior (including its offline posture) is unchanged.
  const [browseItems, setBrowseItems] = useState<FeedItem[]>([]);
  const [isBrowseLoading, setIsBrowseLoading] = useState(true);
  const [browseError, setBrowseError] = useState<string | null>(null);
  const [hasBrowsed, setHasBrowsed] = useState(false);
  const [browseRetryToken, setBrowseRetryToken] = useState(0);

  const { isOnline } = useNetworkStatus();
  const isOnlineRef = useRef(isOnline);
  useEffect(() => {
    isOnlineRef.current = isOnline;
  }, [isOnline]);

  const retry = useCallback(() => setRetryToken((prev) => prev + 1), []);
  const retryBrowse = useCallback(() => setBrowseRetryToken((prev) => prev + 1), []);

  // Fires once on mount and again only on an explicit retryBrowse().
  // Unlike the query-driven search effect below, this is an automatic
  // initial load, not a user-initiated mutation — so, matching this
  // codebase's own established distinction (feed-context.tsx's initial
  // load never pre-checks isOnline either; only mutations like toggleLike/
  // toggleBookmark do), it doesn't pre-check `isOnline` before fetching.
  // A genuinely offline attempt just fails naturally and lands in the
  // catch block below, surfaced through the same friendly error + retry
  // UI as any other load failure.
  useEffect(() => {
    let isCancelled = false;

    // setIsBrowseLoading/setBrowseError are deferred inside this first
    // .then() (not called synchronously in the effect body), matching
    // feed-context.tsx's/goal-context.tsx's own established pattern for
    // the same react-hooks/set-state-in-effect rule.
    Promise.resolve()
      .then(() => {
        setIsBrowseLoading(true);
        setBrowseError(null);
        if (!supabase) return null;
        return supabase.rpc('get_opportunity_feed', {
          p_cursor_page_rank: null,
          p_limit: BROWSE_LIMIT,
          p_kinds: BROWSE_KINDS,
        });
      })
      .then(async (result) => {
        if (isCancelled) return;
        if (!result) {
          setIsBrowseLoading(false);
          return;
        }
        const { data, error: fetchError } = result;
        if (fetchError) throw fetchError;
        const rows = (data as OpportunityFeedRpcRow[] | null) ?? [];
        const mapped = rows.map(mapRpcRowToFeedItem).filter((item): item is FeedItem => item !== null);
        setBrowseItems(await resolveMediaUrls(mapped));
        setHasBrowsed(true);
        setIsBrowseLoading(false);
      })
      .catch((err) => {
        if (isCancelled) return;
        setBrowseError(friendlyError(err, 'Could not load content to browse.'));
        setHasBrowsed(true);
        setIsBrowseLoading(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [browseRetryToken]);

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
        setCommunities([]);
        setError(null);
        setHasSearched(false);
      });
      return () => {
        isCancelled = true;
      };
    }

    const timer = setTimeout(async () => {
      if (!isOnlineRef.current) {
        // Suppressed entirely — no RPC attempted, no state touched. The
        // caller renders its own offline UI directly from `isOnline`;
        // this effect deliberately does not run again just because
        // connectivity returns (isOnline is not one of this effect's own
        // dependencies below) — only a genuine query change or retry()
        // reaches this point again, per the approved design.
        return;
      }
      setIsSearching(true);
      setError(null);
      try {
        const [peopleResult, contentResult, communitiesResult] = await Promise.all([
          supabase!.rpc('search_users', { p_query: trimmed, p_limit: RESULT_LIMIT }),
          supabase!.rpc('search_feed_items', { p_query: trimmed, p_limit: RESULT_LIMIT }),
          DISCOVERY_V2_ENABLED
            ? supabase!.rpc('search_communities', { p_query: trimmed, p_limit: RESULT_LIMIT })
            : Promise.resolve({ data: [] as CommunitySearchResult[], error: null }),
        ]);
        if (isCancelled) return;
        if (peopleResult.error) throw peopleResult.error;
        if (contentResult.error) throw contentResult.error;
        if (communitiesResult.error) throw communitiesResult.error;

        setPeople((peopleResult.data as Profile[] | null) ?? []);
        const rows = (contentResult.data as FeedItemRpcRow[] | null) ?? [];
        const mapped = rows.map(mapRpcRowToFeedItem).filter((item): item is FeedItem => item !== null);
        setContent(await resolveMediaUrls(mapped));
        setCommunities((communitiesResult.data as CommunitySearchResult[] | null) ?? []);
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
  }, [query, retryToken]);

  return {
    query,
    setQuery,
    people,
    content,
    communities,
    isSearching,
    error,
    hasSearched,
    isOnline,
    retry,
    resultLimit: RESULT_LIMIT,
    browseItems,
    isBrowseLoading,
    browseError,
    hasBrowsed,
    retryBrowse,
  };
}
