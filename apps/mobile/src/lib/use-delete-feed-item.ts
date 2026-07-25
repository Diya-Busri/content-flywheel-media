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
 * F9.5 — the sole client-side call site for delete_feed_item, covering
 * every feed_items-backed kind (post, progress update, recommendation,
 * opportunity, help request, offer, poll) with one shared implementation,
 * matching create_feed_listing's own "one RPC, several kinds" shape. Soft
 * delete only — the RPC itself never issues a hard DELETE (see its own
 * migration comment); this hook adds no logic beyond translating the
 * RPC's result, the same "hook does the raw write, caller owns state"
 * split as useOfferStatus/useOfferHides.
 */
export function useDeleteFeedItem() {
  const deleteFeedItem = useCallback(async (feedItemId: string): Promise<ActionResult> => {
    if (!supabase) return { ok: false, error: 'Not signed in.' };
    const { error } = await supabase.rpc('delete_feed_item', { p_feed_item_id: feedItemId });
    if (error) return { ok: false, error: friendlyError(error, 'Could not delete this.') };
    return { ok: true };
  }, []);

  return { deleteFeedItem };
}
