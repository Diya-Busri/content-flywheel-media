import type { ProgressActivityWeek } from '@feedforward/shared';
import { useCallback, useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

/**
 * The caller's own per-week progress activity (get_progress_activity),
 * backing the multi-week strip on the momentum element. Self-scoped, no
 * client-side aggregation — it renders exactly what the RPC returns
 * (oldest bucket first).
 *
 * Fails soft, like the momentum element it feeds: a missing RPC (before
 * the migration is applied) or any error yields an empty series, so the
 * strip is simply absent rather than an alarming state — the "this week"
 * line above it stands on its own regardless.
 */
export function useProgressActivity(weeks = 8) {
  const [activity, setActivity] = useState<ProgressActivityWeek[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!supabase) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('get_progress_activity', { p_weeks: weeks });
    if (rpcError) {
      setError(rpcError.message);
      setActivity([]);
      setIsLoading(false);
      return;
    }
    setActivity((data as ProgressActivityWeek[] | null) ?? []);
    setIsLoading(false);
  }, [weeks]);

  useEffect(() => {
    // Deferred a microtask, not called synchronously in the effect body —
    // matches use-weekly-review.ts's own established pattern.
    Promise.resolve().then(() => refresh());
  }, [refresh]);

  return { activity, isLoading, error, refresh };
}
