import type { Profile } from '@feedforward/shared';
import { useCallback, useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

const SUGGESTED_LIMIT = 10;

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

/**
 * Discover's own suggested-accounts fetch — the people-discovery module of
 * the V1 Discover hub. Reads the existing get_suggested_accounts RPC (no new
 * backend) with its own screen-scoped state, deliberately NOT reused from
 * feed-context.tsx: that provider owns Home's feed plus its own copy of the
 * suggestions for the Home empty state, and Discover must not depend on Home
 * logic. Matches the other feed hooks' initial-load posture — a single
 * deferred fetch on mount, an isMounted guard, and an explicit retry token;
 * an offline attempt surfaces through the same friendly-error path as any
 * load failure (like use-search.ts's browse fetch), not a separate branch.
 * The RPC's own ranking is used as-is (unpersonalized until discovery_v2).
 */
export function useSuggestedAccounts() {
  const [accounts, setAccounts] = useState<Profile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    let isMounted = true;
    Promise.resolve().then(async () => {
      if (!supabase) {
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      setError(null);
      const { data, error: fetchError } = await supabase.rpc('get_suggested_accounts', { p_limit: SUGGESTED_LIMIT });
      if (!isMounted) return;
      if (fetchError) {
        setError(friendlyError(fetchError, 'Could not load suggestions.'));
        setIsLoading(false);
        return;
      }
      setAccounts((data as Profile[] | null) ?? []);
      setIsLoading(false);
    });
    return () => {
      isMounted = false;
    };
  }, [retryToken]);

  const retry = useCallback(() => setRetryToken((token) => token + 1), []);

  return { accounts, isLoading, error, retry };
}
