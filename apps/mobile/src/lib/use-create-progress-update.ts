import {
  createProgressUpdateSchema,
  getGoalType,
  type GoalStage,
  type PostPurpose,
  type UserGoal,
} from '@feedforward/shared';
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

/** Resolves a goal's display label the same way any other screen in this
 * app would — custom_label takes priority, falling back to the code-owned
 * GOAL_TYPES label. Computed here, not server-side: create_progress_update
 * stores whatever is passed in as a permanent snapshot (see its migration
 * comment for why user_goals can't be joined live for other viewers).
 * Exported so the composer screen can reuse it for the goal picker's
 * option labels — one implementation, not a second copy. */
export function resolveGoalLabel(goal: UserGoal): string | null {
  if (goal.custom_label?.trim()) return goal.custom_label.trim();
  if (goal.goal_type_slug) return getGoalType(goal.goal_type_slug)?.label ?? null;
  return null;
}

export type CreateProgressUpdateParams = {
  body: string;
  goal: UserGoal | null;
  stageTo: GoalStage | null;
  /** Optional structured purpose tag (Phase 7, Task 7.2) — accepted and
   * threaded through to create_progress_update, but nothing in the
   * composer UI sets this yet (no picker exists — that's a later task).
   * Optional so every existing call site keeps working unchanged. */
  purpose?: PostPurpose | null;
  /** Optional challenge to log this update against — set when the composer
   * was opened from a challenge's "Log today". */
  challengeId?: string | null;
};

/**
 * Kept separate from feed-context.tsx, which owns feed *reading* and
 * mutating *existing* items — creation is a one-shot RPC call, not a
 * feed-item mutation. Media upload is not wired up yet (no picker exists
 * in the composer in this first pass — see the Progress Update
 * architecture plan's note on shipping text-only first); the RPC's
 * p_media param already accepts it, so attaching media later is additive
 * here, not a rework.
 */
export function useCreateProgressUpdate() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const createProgressUpdate = useCallback(
    async ({ body, goal, stageTo, purpose = null, challengeId = null }: CreateProgressUpdateParams): Promise<ActionResult> => {
      if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };

      const goalLabel = goal ? resolveGoalLabel(goal) : null;
      const parsed = createProgressUpdateSchema.safeParse({
        body,
        userGoalId: goal?.id ?? null,
        goalLabel,
        stageTo,
        purpose,
        media: [],
        challengeId,
      });
      if (!parsed.success) {
        return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid progress update.' };
      }

      const { error } = await supabase.rpc('create_progress_update', {
        p_body: parsed.data.body,
        p_user_goal_id: parsed.data.userGoalId ?? null,
        p_goal_label: parsed.data.goalLabel ?? null,
        p_stage_to: parsed.data.stageTo ?? null,
        p_media: [],
        p_purpose: parsed.data.purpose ?? null,
        p_challenge_id: parsed.data.challengeId ?? null,
      });

      if (error) return { ok: false, error: friendlyError(error, 'Could not share your update.') };
      return { ok: true };
    },
    [userId]
  );

  return { createProgressUpdate };
}
