import { useCallback, useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

type FollowCountsRow = { follower_count: number; following_count: number };

/**
 * F10 (Launch Blocker 2) — get_follow_counts() is a SECURITY DEFINER RPC
 * because follows' own RLS is participant-only (see that migration's own
 * comment); this is the sole client call site. Used identically by both
 * (tabs)/profile.tsx (own profile) and profile/[username].tsx (public
 * profile) — parameterized by userId rather than "self vs. other",
 * matching how useLikeBookmark/useFollowAccount are single small hooks
 * reused by every caller that needs them.
 *
 * No error is surfaced as a blocking UI state — a failed or unavailable
 * count just renders nothing (see FollowCounts component), since this is
 * secondary, non-essential profile chrome, not a primary action.
 */
export function useFollowCounts(userId: string | null) {
  const [counts, setCounts] = useState<FollowCountsRow | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!supabase || !userId) {
      setIsLoading(false);
      return;
    }
    setError(null);
    try {
      const { data, error: rpcError } = await supabase.rpc('get_follow_counts', { p_user_id: userId });
      if (rpcError) throw rpcError;
      setCounts((data as FollowCountsRow[] | null)?.[0] ?? null);
    } catch (err) {
      setError(friendlyError(err, 'Could not load follow counts.'));
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    let isMounted = true;
    // Deferred a microtask, not called synchronously in the effect body —
    // matches feed-context.tsx's/use-current-direction.ts's own
    // established pattern.
    Promise.resolve().then(() => {
      if (!isMounted) return;
      refresh();
    });
    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh already depends on userId; re-running this effect on refresh's own identity change would re-trigger the same fetch redundantly.
  }, [userId]);

  return {
    followerCount: counts?.follower_count ?? null,
    followingCount: counts?.following_count ?? null,
    isLoading,
    error,
    refresh,
  };
}
