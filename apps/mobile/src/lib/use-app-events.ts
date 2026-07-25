import type { AppEventType } from '@feedforward/shared';
import { useCallback } from 'react';

import { supabase } from '@/lib/supabase';

/**
 * Task 12.1 — client-side event-emission wrapper. record_app_event (Task
 * 12.2) is the sole write path onto app_events — no client role has a
 * direct insert grant, so this hook never touches the table itself.
 * Fire-and-forget by design: a failed event recording should never block
 * or surface an error for whatever the user was actually doing.
 */
export function useAppEvents() {
  const recordEvent = useCallback(
    async (eventType: AppEventType, options?: { feedItemId?: string; metadata?: Record<string, unknown> }) => {
      if (!supabase) return;
      const { error } = await supabase.rpc('record_app_event', {
        p_event_type: eventType,
        p_feed_item_id: options?.feedItemId ?? null,
        p_metadata: options?.metadata ?? null,
      });
      if (error) {
        console.warn('[app-events] failed to record event:', error.message);
      }
    },
    [],
  );

  return { recordEvent };
}
