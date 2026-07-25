import type { CurrentDirection } from '@feedforward/shared';
import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

/**
 * The caller's own "current direction" (Task 5.1's get_current_direction()
 * RPC), consumed by feed-screen.tsx's new card (Task 5.2). Lives in
 * FeedScreen itself, not inside the card component — CurrentDirectionCard
 * is purely presentational, receiving data/callbacks via props, per
 * explicit instruction.
 *
 * `enabled` gates every network effect, not just rendering — with it
 * false (goal_personalisation_v1 off), this hook never calls the RPC at
 * all, matching every other flag in this app disabling its feature's
 * network behavior entirely, not just its UI. Since FeedScreen must call
 * this hook unconditionally (React's rules of hooks), the flag has to be
 * threaded through as a parameter rather than skipping the call outright.
 */
export function useCurrentDirection(enabled: boolean) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const [data, setData] = useState<CurrentDirection | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled || !supabase || !userId) return;
    setError(null);
    try {
      const { data: rows, error: rpcError } = await supabase.rpc('get_current_direction');
      if (rpcError) throw rpcError;
      setData((rows as CurrentDirection[] | null)?.[0] ?? null);
    } catch (err) {
      setError(friendlyError(err, 'Could not load your current direction.'));
    } finally {
      setIsLoading(false);
    }
  }, [enabled, userId]);

  useEffect(() => {
    let isMounted = true;
    // Deferred a microtask, not called synchronously in the effect body —
    // matches feed-context.tsx's own established pattern.
    Promise.resolve().then(() => {
      if (!isMounted) return;
      if (!enabled) {
        setIsLoading(false);
        return;
      }
      refresh();
    });
    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh already depends on enabled/userId; re-running this effect on refresh's own identity change would re-trigger the same fetch redundantly.
  }, [enabled, userId]);

  return { data, isLoading, error, refresh };
}
