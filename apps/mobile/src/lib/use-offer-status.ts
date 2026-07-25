import { useCallback } from 'react';

import type { ActionResult } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

/**
 * Task 14.8 — the sole client-side call site for set_offer_status, the
 * RPC's own comment (20260730170000) calls "the sole permitted post-
 * creation mutation path for offers." No optimistic state here — the two
 * call sites (own-profile OfferCard, offer-analytics screen) each own
 * their own local status after a successful call, the same "hook does
 * the raw write, caller owns state" split as useLikeBookmark/useOfferHides.
 */
export function useOfferStatus() {
  const setOfferStatus = useCallback(async (offerId: string, status: 'active' | 'archived'): Promise<ActionResult> => {
    if (!supabase) return { ok: false, error: 'Not signed in.' };
    const { error } = await supabase.rpc('set_offer_status', { p_offer_id: offerId, p_status: status });
    if (error) return { ok: false, error: friendlyError(error, 'Could not update this offer.') };
    return { ok: true };
  }, []);

  return { setOfferStatus };
}
