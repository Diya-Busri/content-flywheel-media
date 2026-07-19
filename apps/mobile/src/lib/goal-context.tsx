import {
  CONSENT_VERSIONS,
  contentAnalysisConsentInputSchema,
  intentInputSchema,
  memoryEntryInputSchema,
  obstacleInputSchema,
  userGoalInputSchema,
  type ConsentEvent,
  type GoalStage,
  type GoalStatus,
  type IntentInput,
  type MemoryEntryInput,
  type ObstacleInput,
  type UserGoal,
  type UserGoalInput,
  type UserIntent,
  type UserMemoryEntry,
  type UserObstacle,
} from '@feedforward/shared';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { ActionResult } from '@/lib/auth-context';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

type GoalContextValue = {
  isLoading: boolean;
  goals: UserGoal[];
  /** Derived from goals — the single row with is_focus = true, if any. */
  focusGoal: UserGoal | null;
  obstacles: UserObstacle[];
  currentIntent: UserIntent | null;
  memory: UserMemoryEntry[];
  /** Derived from the latest consent_events row of type content_analysis.
   * Defaults to false (opted out) when no row exists yet. */
  contentAnalysisConsent: boolean;
  refreshAll: () => Promise<void>;
  /**
   * Inserts a new goal. If the user has no focus goal yet, this one
   * becomes the focus automatically (keeps onboarding, which creates
   * exactly one goal, to a single step).
   */
  createGoal: (input: UserGoalInput) => Promise<ActionResult>;
  updateGoalStatus: (goalId: string, status: GoalStatus) => Promise<ActionResult>;
  updateGoalStage: (goalId: string, stage: GoalStage) => Promise<ActionResult>;
  setFocusGoal: (goalId: string) => Promise<ActionResult>;
  addObstacle: (input: ObstacleInput) => Promise<ActionResult>;
  resolveObstacle: (obstacleId: string) => Promise<ActionResult>;
  setCurrentIntent: (input: IntentInput) => Promise<ActionResult>;
  upsertMemoryEntry: (input: MemoryEntryInput) => Promise<ActionResult>;
  deleteMemoryEntry: (entryId: string) => Promise<ActionResult>;
  updateContentAnalysisConsent: (granted: boolean) => Promise<ActionResult>;
};

const GoalContext = createContext<GoalContextValue | null>(null);

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

async function fetchUserGoals(userId: string): Promise<UserGoal[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('user_goals')
    .select('*')
    .eq('user_id', userId)
    .order('started_at', { ascending: true });
  if (error) {
    console.warn('[goals] failed to load goals:', error.message);
    return [];
  }
  return (data as UserGoal[] | null) ?? [];
}

async function fetchUserObstacles(userId: string): Promise<UserObstacle[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('user_obstacles')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) {
    console.warn('[goals] failed to load obstacles:', error.message);
    return [];
  }
  return (data as UserObstacle[] | null) ?? [];
}

async function fetchLatestIntent(userId: string): Promise<UserIntent | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('user_intents')
    .select('*')
    .eq('user_id', userId)
    // seq, not set_at: two inserts can share a timestamptz value at its
    // clock precision, and only the identity column is a guaranteed
    // deterministic tiebreaker.
    .order('seq', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.warn('[goals] failed to load current intent:', error.message);
    return null;
  }
  return (data as UserIntent | null) ?? null;
}

async function fetchUserMemory(userId: string): Promise<UserMemoryEntry[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from('user_memory').select('*').eq('user_id', userId);
  if (error) {
    console.warn('[goals] failed to load memory:', error.message);
    return [];
  }
  return (data as UserMemoryEntry[] | null) ?? [];
}

async function fetchLatestContentAnalysisConsent(userId: string): Promise<ConsentEvent | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('consent_events')
    .select('*')
    .eq('user_id', userId)
    .eq('consent_type', 'content_analysis')
    .order('seq', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.warn('[goals] failed to load content-analysis consent:', error.message);
    return null;
  }
  return (data as ConsentEvent | null) ?? null;
}

export function GoalProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const [isLoading, setIsLoading] = useState(true);
  const [goals, setGoals] = useState<UserGoal[]>([]);
  const [obstacles, setObstacles] = useState<UserObstacle[]>([]);
  const [currentIntent, setCurrentIntentState] = useState<UserIntent | null>(null);
  const [memory, setMemory] = useState<UserMemoryEntry[]>([]);
  const [contentAnalysisConsent, setContentAnalysisConsent] = useState(false);

  async function loadAll(id: string) {
    const [nextGoals, nextObstacles, nextIntent, nextMemory, nextConsent] = await Promise.all([
      fetchUserGoals(id),
      fetchUserObstacles(id),
      fetchLatestIntent(id),
      fetchUserMemory(id),
      fetchLatestContentAnalysisConsent(id),
    ]);
    return {
      goals: nextGoals,
      obstacles: nextObstacles,
      intent: nextIntent,
      memory: nextMemory,
      consent: nextConsent?.granted ?? false,
    };
  }

  // All setState calls below happen inside the .then() callback, never
  // directly in the effect body — same pattern already established in
  // auth-context.tsx, since a bare synchronous setState in an effect body
  // triggers cascading renders (react-hooks/set-state-in-effect).
  useEffect(() => {
    let isMounted = true;

    Promise.resolve()
      .then(() => (userId ? loadAll(userId) : { goals: [], obstacles: [], intent: null, memory: [], consent: false }))
      .then((result) => {
        if (!isMounted) return;
        setGoals(result.goals);
        setObstacles(result.obstacles);
        setCurrentIntentState(result.intent);
        setMemory(result.memory);
        setContentAnalysisConsent(result.consent);
        setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [userId]);

  const value = useMemo<GoalContextValue>(
    () => ({
      isLoading,
      goals,
      focusGoal: goals.find((goal) => goal.is_focus) ?? null,
      obstacles,
      currentIntent,
      memory,
      contentAnalysisConsent,

      async refreshAll() {
        if (!userId) return;
        await loadAll(userId);
      },

      async createGoal(input) {
        if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
        const parsed = userGoalInputSchema.safeParse(input);
        if (!parsed.success) {
          return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid goal.' };
        }

        const { data, error } = await supabase
          .from('user_goals')
          .insert({
            user_id: userId,
            goal_type_slug: parsed.data.goalTypeSlug ?? null,
            custom_label: parsed.data.customLabel?.trim() || null,
          })
          .select('*')
          .single();

        if (error) return { ok: false, error: friendlyError(error, 'Could not save goal.') };
        const newGoal = data as UserGoal;

        // First goal for this user becomes the focus automatically, so
        // onboarding (which creates exactly one goal) doesn't need a
        // second round-trip.
        const hasExistingFocus = goals.some((goal) => goal.is_focus);
        if (!hasExistingFocus) {
          const { data: focused, error: focusError } = await supabase.rpc('set_focus_goal', {
            p_goal_id: newGoal.id,
          });
          if (!focusError && focused) {
            setGoals((prev) => [...prev, focused as UserGoal]);
            return { ok: true };
          }
        }

        setGoals((prev) => [...prev, newGoal]);
        return { ok: true };
      },

      async updateGoalStatus(goalId, status) {
        if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
        const { data, error } = await supabase
          .from('user_goals')
          .update({ status })
          .eq('id', goalId)
          .select('*')
          .single();
        if (error) return { ok: false, error: friendlyError(error, 'Could not update goal.') };
        setGoals((prev) => prev.map((goal) => (goal.id === goalId ? (data as UserGoal) : goal)));
        return { ok: true };
      },

      async updateGoalStage(goalId, stage) {
        if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
        const { data, error } = await supabase
          .from('user_goals')
          .update({ current_stage: stage })
          .eq('id', goalId)
          .select('*')
          .single();
        if (error) return { ok: false, error: friendlyError(error, 'Could not update goal.') };
        setGoals((prev) => prev.map((goal) => (goal.id === goalId ? (data as UserGoal) : goal)));
        return { ok: true };
      },

      async setFocusGoal(goalId) {
        if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
        const { error } = await supabase.rpc('set_focus_goal', { p_goal_id: goalId });
        if (error) return { ok: false, error: friendlyError(error, 'Could not switch focus.') };
        // Re-fetch rather than reconstruct locally — the RPC unsets the
        // previous focus row server-side too, and this keeps both in sync
        // without guessing which row that was.
        setGoals(await fetchUserGoals(userId));
        return { ok: true };
      },

      async addObstacle(input) {
        if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
        const parsed = obstacleInputSchema.safeParse(input);
        if (!parsed.success) {
          return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid obstacle.' };
        }

        const { data, error } = await supabase
          .from('user_obstacles')
          .insert({
            user_id: userId,
            user_goal_id: parsed.data.userGoalId,
            tag_slug: parsed.data.tagSlug ?? null,
            note: parsed.data.note?.trim() || null,
          })
          .select('*')
          .single();

        if (error) return { ok: false, error: friendlyError(error, 'Could not save obstacle.') };
        setObstacles((prev) => [data as UserObstacle, ...prev]);
        return { ok: true };
      },

      async resolveObstacle(obstacleId) {
        if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
        const { data, error } = await supabase
          .from('user_obstacles')
          .update({ status: 'resolved', resolved_at: new Date().toISOString() })
          .eq('id', obstacleId)
          .select('*')
          .single();
        if (error) return { ok: false, error: friendlyError(error, 'Could not update obstacle.') };
        setObstacles((prev) => prev.map((obstacle) => (obstacle.id === obstacleId ? (data as UserObstacle) : obstacle)));
        return { ok: true };
      },

      async setCurrentIntent(input) {
        if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
        const parsed = intentInputSchema.safeParse(input);
        if (!parsed.success) {
          return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid intent.' };
        }

        // Append-only: a changed intent is always a new row, never an
        // update to the previous one.
        const { data, error } = await supabase
          .from('user_intents')
          .insert({
            user_id: userId,
            user_goal_id: parsed.data.userGoalId ?? null,
            intent_slug: parsed.data.intentSlug ?? null,
            custom_text: parsed.data.customText?.trim() || null,
          })
          .select('*')
          .single();

        if (error) return { ok: false, error: friendlyError(error, 'Could not save what you need.') };
        setCurrentIntentState(data as UserIntent);
        return { ok: true };
      },

      async upsertMemoryEntry(input) {
        if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
        const parsed = memoryEntryInputSchema.safeParse(input);
        if (!parsed.success) {
          return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid entry.' };
        }

        const { data, error } = await supabase
          .from('user_memory')
          .upsert(
            {
              user_id: userId,
              category: parsed.data.category,
              key: parsed.data.key,
              value: parsed.data.value,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,category,key' }
          )
          .select('*')
          .single();

        if (error) return { ok: false, error: friendlyError(error, 'Could not save that.') };
        const entry = data as UserMemoryEntry;
        setMemory((prev) => [...prev.filter((existing) => existing.id !== entry.id), entry]);
        return { ok: true };
      },

      async deleteMemoryEntry(entryId) {
        if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
        const { error } = await supabase.from('user_memory').delete().eq('id', entryId);
        if (error) return { ok: false, error: friendlyError(error, 'Could not remove that.') };
        setMemory((prev) => prev.filter((entry) => entry.id !== entryId));
        return { ok: true };
      },

      async updateContentAnalysisConsent(granted) {
        if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
        const parsed = contentAnalysisConsentInputSchema.safeParse({ granted });
        if (!parsed.success) {
          return { ok: false, error: 'Invalid value.' };
        }

        const { error } = await supabase.from('consent_events').insert({
          user_id: userId,
          consent_type: 'content_analysis',
          granted: parsed.data.granted,
          version: CONSENT_VERSIONS.contentAnalysis,
          source: 'account_settings',
        });

        if (error) return { ok: false, error: friendlyError(error, 'Could not update your preference.') };
        setContentAnalysisConsent(parsed.data.granted);
        return { ok: true };
      },
    }),
    [isLoading, goals, obstacles, currentIntent, memory, contentAnalysisConsent, userId]
  );

  return <GoalContext.Provider value={value}>{children}</GoalContext.Provider>;
}

export function useGoals(): GoalContextValue {
  const ctx = useContext(GoalContext);
  if (!ctx) throw new Error('useGoals must be used within a GoalProvider');
  return ctx;
}
