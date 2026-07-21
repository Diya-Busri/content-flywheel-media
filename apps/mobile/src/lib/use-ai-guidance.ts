import { askGuidanceSchema, type GuidanceCategory } from '@feedforward/shared';
import { useCallback } from 'react';

import { supabase } from '@/lib/supabase';

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

export type AskGuidanceResult = { ok: true; response: string } | { ok: false; error: string };

/**
 * One-shot only — submitted, processed, returned, discarded. No request or
 * response is held onto here beyond the single call; the caller (the
 * ai-guidance screen) is responsible for its own transient display state.
 * Kept separate from feed-context.tsx/goal-context.tsx for the same reason
 * every other use-create-*.ts hook is: this is a single action, not
 * ongoing state a provider should own.
 */
export function useAskAiGuidance() {
  const askGuidance = useCallback(async (category: GuidanceCategory, question: string): Promise<AskGuidanceResult> => {
    if (!supabase) return { ok: false, error: 'Not signed in.' };

    const parsed = askGuidanceSchema.safeParse({
      category,
      question: question.trim().length > 0 ? question.trim() : undefined,
    });
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid request.' };
    }

    const { data, error } = await supabase.functions.invoke('ai-guidance', {
      body: parsed.data,
    });

    if (error) return { ok: false, error: friendlyError(error, 'Could not get guidance right now.') };
    const response = (data as { response?: string } | null)?.response;
    if (!response) return { ok: false, error: 'Could not get guidance right now.' };
    return { ok: true, response };
  }, []);

  return { askGuidance };
}
