import type { OfferAnalytics } from '@feedforward/shared';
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
 * Task 14.7 — one offer's own author-only aggregate analytics. Mirrors
 * useWeeklyReview's shape (single-row RPC, no client-side aggregation of
 * its own) parameterized by offerId, since get_offer_analytics takes
 * p_offer_id unlike get_weekly_review's no-arg self-scoping. CTR is
 * computed here, client-side, from the raw counts — get_offer_analytics
 * deliberately returns no stored ctr (the approved architecture: a
 * derived metric that would need its own versioning if ever stored).
 */
export function useOfferAnalytics(offerId: string) {
  const [analytics, setAnalytics] = useState<OfferAnalytics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!supabase) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('get_offer_analytics', { p_offer_id: offerId });
    if (rpcError) {
      setError(friendlyError(rpcError, 'Could not load this offer’s analytics.'));
      setIsLoading(false);
      return;
    }
    const row = (Array.isArray(data) ? data[0] : data) as OfferAnalytics | undefined;
    setAnalytics(row ?? null);
    setIsLoading(false);
  }, [offerId]);

  useEffect(() => {
    // Deferred a microtask, matching use-weekly-review.ts's own established pattern.
    Promise.resolve().then(() => refresh());
  }, [refresh]);

  return { analytics, isLoading, error, refresh };
}

export function computeClickThroughRate(analytics: Pick<OfferAnalytics, 'impressions' | 'clicks'>): number | null {
  if (analytics.impressions === 0) return null;
  return analytics.clicks / analytics.impressions;
}
