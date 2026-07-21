import { createReportSchema, type ReportKind, type ReportReason } from '@feedforward/shared';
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

export type CreateReportParams = {
  kind: ReportKind;
  targetId: string;
  reason: ReportReason;
  details: string;
};

/**
 * Single creation entry point — create_report is the sole write path onto
 * reports (no client SELECT/UPDATE/DELETE exists at all, see that
 * migration's comment). Submitting a report only ever creates a report
 * row; it never changes what the reporter or anyone else sees — that
 * stays entirely separate from useBlockUser().
 */
export function useCreateReport() {
  const createReport = useCallback(async (params: CreateReportParams): Promise<ActionResult> => {
    if (!supabase) return { ok: false, error: 'Not signed in.' };

    const parsed = createReportSchema.safeParse({
      kind: params.kind,
      targetId: params.targetId,
      reason: params.reason,
      details: params.details.trim().length > 0 ? params.details.trim() : undefined,
    });
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid report.' };
    }

    const { error } = await supabase.rpc('create_report', {
      p_kind: parsed.data.kind,
      p_reason: parsed.data.reason,
      p_target_id: parsed.data.targetId,
      p_details: parsed.data.details ?? null,
    });

    if (error) return { ok: false, error: friendlyError(error, 'Could not submit your report.') };
    return { ok: true };
  }, []);

  return { createReport };
}
