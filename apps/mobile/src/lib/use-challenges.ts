import type { ChallengeCadence, CommunityChallenge } from '@feedforward/shared';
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

/** Local yyyy-mm-dd (not UTC) so a duration reads from the user's own today. */
function toISODate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

type CreateChallengeInput = {
  communityId: string;
  title: string;
  description?: string;
  cadence: ChallengeCadence;
  durationDays: number;
};

/**
 * Create/join actions only — thin wrappers over create_challenge /
 * join_challenge, the same action/read split useCommunityActions and every
 * other action hook uses. The form picks a duration in days; this turns it
 * into starts_on = today / ends_on = today + (days - 1), so a "7 days"
 * challenge runs today through the 7th day inclusive.
 */
export function useChallengeActions() {
  const create = useCallback(async (input: CreateChallengeInput): Promise<ActionResult & { id?: string }> => {
    if (!supabase) return { ok: false, error: 'Not signed in.' };
    const start = new Date();
    const end = new Date();
    end.setDate(end.getDate() + input.durationDays - 1);
    const { data, error } = await supabase.rpc('create_challenge', {
      p_community_id: input.communityId,
      p_title: input.title,
      p_description: input.description ?? null,
      p_cadence: input.cadence,
      p_starts_on: toISODate(start),
      p_ends_on: toISODate(end),
    });
    if (error) return { ok: false, error: friendlyError(error, 'Could not create this challenge.') };
    return { ok: true, id: data as string };
  }, []);

  const join = useCallback(async (challengeId: string): Promise<ActionResult> => {
    if (!supabase) return { ok: false, error: 'Not signed in.' };
    const { error } = await supabase.rpc('join_challenge', { p_challenge_id: challengeId });
    if (error) return { ok: false, error: friendlyError(error, 'Could not join this challenge.') };
    return { ok: true };
  }, []);

  return { create, join };
}

/**
 * One community's challenges (get_community_challenges) — the list shown on
 * the community detail screen, each with its participant count and the
 * caller's joined flag. Owns an optimistic join so the button flips instantly.
 */
export function useCommunityChallenges(communityId: string | undefined) {
  const [challenges, setChallenges] = useState<CommunityChallenge[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { join } = useChallengeActions();

  const refresh = useCallback(async () => {
    if (!supabase || !communityId) {
      setChallenges([]);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await supabase.rpc('get_community_challenges', {
        p_community_id: communityId,
      });
      if (fetchError) throw fetchError;
      setChallenges((data as CommunityChallenge[] | null) ?? []);
    } catch (err) {
      setError(friendlyError(err, 'Could not load challenges.'));
    } finally {
      setIsLoading(false);
    }
  }, [communityId]);

  useEffect(() => {
    Promise.resolve().then(() => refresh());
  }, [refresh]);

  const doJoin = useCallback(
    async (challengeId: string): Promise<ActionResult> => {
      setChallenges((prev) =>
        prev.map((c) => (c.id === challengeId ? { ...c, joined: true, participant_count: c.participant_count + 1 } : c))
      );
      const result = await join(challengeId);
      if (!result.ok) {
        setChallenges((prev) =>
          prev.map((c) =>
            c.id === challengeId ? { ...c, joined: false, participant_count: Math.max(0, c.participant_count - 1) } : c
          )
        );
      }
      return result;
    },
    [join]
  );

  return { challenges, isLoading, error, refresh, join: doJoin };
}

/** A local-date key (year-month-day) so day comparisons use the device's own
 * timezone, not UTC — a log at 11pm counts for that local day. */
function localDayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/**
 * The caller's current streak for a challenge: consecutive days (in local
 * time) they've logged, ending today — or yesterday, if they haven't logged
 * yet today but the run is still alive. Computed from the caller's own log
 * timestamps (read directly; the progress_updates RLS already lets an author
 * read their own rows), so no RPC and correct in the user's timezone.
 */
function computeStreak(timestamps: string[]): number {
  const days = new Set(timestamps.map((t) => localDayKey(new Date(t))));
  if (days.size === 0) return 0;

  const cursor = new Date();
  // If today isn't logged yet, the streak is only still alive if yesterday
  // was; start the count from there rather than breaking it prematurely.
  if (!days.has(localDayKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!days.has(localDayKey(cursor))) return 0;
  }

  let streak = 0;
  while (days.has(localDayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** The caller's own logging streak for one challenge (see computeStreak). */
export function useChallengeStreak(challengeId: string | undefined) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [streak, setStreak] = useState(0);

  const refresh = useCallback(async () => {
    if (!supabase || !challengeId || !userId) {
      setStreak(0);
      return;
    }
    const { data, error } = await supabase
      .from('progress_updates')
      .select('created_at')
      .eq('challenge_id', challengeId)
      .eq('author_id', userId);
    if (error || !data) {
      setStreak(0);
      return;
    }
    setStreak(computeStreak((data as { created_at: string }[]).map((row) => row.created_at)));
  }, [challengeId, userId]);

  useEffect(() => {
    Promise.resolve().then(() => refresh());
  }, [refresh]);

  return { streak, refresh };
}
