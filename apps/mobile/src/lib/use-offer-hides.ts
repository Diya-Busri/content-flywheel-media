import { useCallback } from 'react';

import type { ActionResult } from '@/lib/auth-context';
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
 * Phase 14 (Task 14.5) — Hide, offer-scoped. Same shape as useLikeBookmark's
 * bookmarkFeedItem/unbookmarkFeedItem: a thin wrapper over a direct table
 * write against offer_hides, whose own RLS (20260730110000) already scopes
 * insert/delete to the caller's own row — no RPC wrapper needed, matching
 * that precedent exactly. One-way only from the feed's own perspective: a
 * hidden offer is immediately excluded by get_opportunity_feed's/search_
 * feed_items' own candidate filters, so there is no "unhide" affordance
 * inside a feed a hidden item no longer appears in.
 */
export function useOfferHides() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const hideOffer = useCallback(
    async (offerId: string): Promise<ActionResult> => {
      if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
      const { error } = await supabase.from('offer_hides').insert({ offer_id: offerId, user_id: userId });
      if (error) return { ok: false, error: friendlyError(error, 'Could not hide this offer.') };
      return { ok: true };
    },
    [userId]
  );

  return { hideOffer };
}
