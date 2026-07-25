import type { WeeklyReview } from '@feedforward/shared';
import { useCallback, useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

/**
 * Task 12.3/12.4 — the caller's own weekly review. One RPC, self-scoped;
 * this hook does no client-side aggregation of its own — it renders
 * exactly what get_weekly_review() returns.
 */
export function useWeeklyReview() {
  const [review, setReview] = useState<WeeklyReview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!supabase) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('get_weekly_review');
    if (rpcError) {
      setError(friendlyError(rpcError, 'Could not load your weekly review.'));
      setIsLoading(false);
      return;
    }
    const row = (Array.isArray(data) ? data[0] : data) as WeeklyReview | undefined;
    setReview(row ?? null);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    // Deferred a microtask, not called synchronously in the effect body —
    // matches use-blocks.ts's/use-content-flywheel-connection.ts's own
    // established pattern.
    Promise.resolve().then(() => refresh());
  }, [refresh]);

  return { review, isLoading, error, refresh };
}
