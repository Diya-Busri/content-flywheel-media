import type { ActionPlanItem, ActionPlanSnapshot, GoalStage } from '@feedforward/shared';
import { ACTION_PLAN_TEMPLATE_VERSION } from '@feedforward/shared';
import { useCallback, useEffect, useState } from 'react';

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

type ActionPlanMeta = Omit<ActionPlanSnapshot, 'items'>;
type ActionPlanItemSnapshot = ActionPlanSnapshot['items'][number];

/**
 * Task 6.3 — screen-scoped (not a shared context, matching
 * useCurrentDirection's Task 5.2 precedent: exactly one consumer today,
 * goal-details.tsx). Owns both read state and mutation, since — unlike
 * useLikeBookmark — nothing else in the app calls generate_action_plan or
 * set_action_plan_item_completion, so there's no separate stateless
 * write-path worth extracting; this mirrors use-video-feed.ts's
 * "fetch + optimistic mutate in one hook" shape instead.
 *
 * No useFocusEffect: goal-details.tsx is a stack-pushed screen, not a
 * persistent tab — navigating away and back remounts it, which already
 * refetches naturally.
 *
 * `enabled` gates every network effect, not just rendering — matching
 * useCurrentDirection's (Task 5.2) established convention: with
 * action_plans_v1 off, this hook never calls get_action_plan,
 * generate_action_plan, or set_action_plan_item_completion at all.
 */
export function useActionPlan(userGoalId: string | null, currentStage: GoalStage | null, enabled: boolean) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const [plan, setPlan] = useState<ActionPlanMeta | null>(null);
  const [items, setItems] = useState<ActionPlanItemSnapshot[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled || !supabase || !userId || !userGoalId) {
      setIsLoading(false);
      return;
    }
    setError(null);
    try {
      const { data, error: rpcError } = await supabase.rpc('get_action_plan', { p_user_goal_id: userGoalId });
      if (rpcError) throw rpcError;
      const row = (data as ActionPlanSnapshot[] | null)?.[0] ?? null;
      if (row) {
        const { items: rowItems, ...meta } = row;
        setPlan(meta);
        setItems(rowItems);
      } else {
        setPlan(null);
        setItems([]);
      }
    } catch (err) {
      setError(friendlyError(err, 'Could not load your action plan.'));
    } finally {
      setIsLoading(false);
    }
  }, [enabled, userId, userGoalId]);

  useEffect(() => {
    let isMounted = true;
    // Deferred a microtask, not called synchronously in the effect body —
    // matches feed-context.tsx's own established pattern.
    Promise.resolve().then(() => {
      if (isMounted) refresh();
    });
    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh already depends on enabled/userId/userGoalId; re-running on refresh's own identity change would re-trigger the same fetch redundantly.
  }, [enabled, userId, userGoalId]);

  const isStale = plan !== null && (plan.generated_for_stage !== currentStage || plan.template_version !== ACTION_PLAN_TEMPLATE_VERSION);

  const generate = useCallback(async (): Promise<ActionResult> => {
    if (!enabled || !supabase || !userId || !userGoalId) return { ok: false, error: 'Not signed in.' };
    if (isGenerating) return { ok: false, error: 'Already generating.' };
    setIsGenerating(true);
    setError(null);
    try {
      const { data, error: rpcError } = await supabase.rpc('generate_action_plan', { p_user_goal_id: userGoalId });
      if (rpcError) throw rpcError;
      const row = (data as ActionPlanSnapshot[] | null)?.[0] ?? null;
      if (!row) throw new Error('Generation returned no plan.');
      // Regeneration replaces the full plan atomically from the RPC's own
      // response — never merges into or mutates the previous item list.
      const { items: rowItems, ...meta } = row;
      setPlan(meta);
      setItems(rowItems);
      return { ok: true };
    } catch (err) {
      const message = friendlyError(err, 'Could not generate your action plan.');
      setError(message);
      return { ok: false, error: message };
    } finally {
      setIsGenerating(false);
    }
  }, [enabled, userId, userGoalId, isGenerating]);

  const toggleCompletion = useCallback(
    async (itemId: string): Promise<ActionResult> => {
      if (!enabled || !supabase) return { ok: false, error: 'Not signed in.' };
      const target = items.find((item) => item.id === itemId);
      if (!target) return { ok: false, error: 'Item not found.' };
      const wasComplete = target.is_complete;
      const nextComplete = !wasComplete;

      // Optimistic apply — patches the one item in place; position never
      // changes and the array is never re-sorted, so completing an item
      // never reorders the checklist.
      setItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? { ...item, is_complete: nextComplete, completed_at: nextComplete ? new Date().toISOString() : null }
            : item
        )
      );

      const { data, error: rpcError } = await supabase.rpc('set_action_plan_item_completion', {
        p_action_plan_item_id: itemId,
        p_is_complete: nextComplete,
      });

      if (rpcError) {
        // Roll back to the exact pre-toggle item.
        setItems((prev) => prev.map((item) => (item.id === itemId ? target : item)));
        return { ok: false, error: friendlyError(rpcError, 'Could not update this item.') };
      }

      // Merge the RPC's own authoritative row (e.g. the real completed_at
      // timestamp) rather than trusting the optimistic guess.
      // set_action_plan_item_completion returns public.action_plan_items
      // (a single composite row, not a set) so the response is a bare
      // object, not an array — same shape as set_focus_goal, consumed
      // identically (no [0]) in goal-context.tsx.
      const updated = data as ActionPlanItem | null;
      if (updated) {
        setItems((prev) =>
          prev.map((item) =>
            item.id === itemId ? { ...item, is_complete: updated.is_complete, completed_at: updated.completed_at } : item
          )
        );
      }
      return { ok: true };
    },
    [enabled, items]
  );

  return { plan, items, isLoading, isGenerating, error, isStale, refresh, generate, toggleCompletion };
}
