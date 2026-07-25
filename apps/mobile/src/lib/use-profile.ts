import type { ProfileWithLinks } from '@feedforward/shared';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { ActionResult } from '@/lib/auth-context';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';
import { useFollowAccount } from '@/lib/use-follow';

export type FollowStatus = 'none' | 'pending' | 'accepted';

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

/**
 * A single other-user profile plus the viewer's own follow relationship to
 * them — the data a public profile screen needs. Deliberately independent
 * of feed-context.tsx: this screen has its own local "am I following them"
 * state (the three-state pending/accepted/none label), not a shared
 * feed-item list to keep in sync, so that state itself has no reason to
 * live in the feed provider. follow()/unfollow() route through
 * useFollowAccount() — the same single implementation feed-context.tsx's
 * own followUser also routes through (Task 1.1) — and layer this screen's
 * own optimistic status guess and reload-to-reconcile on top of it.
 */
export function useProfile(username: string | undefined) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const { follow: followAccount, unfollow: unfollowAccount } = useFollowAccount();

  const [profile, setProfile] = useState<ProfileWithLinks | null>(null);
  const [followStatus, setFollowStatus] = useState<FollowStatus>('none');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  // F9 (Year 1.5 frontend audit) — guards against a stale response
  // overwriting a fresher one if `username` changes while a previous
  // load() is still in flight (e.g. this hook's screen instance getting
  // reused for a different profile). Same request-token pattern already
  // used by sign-up.tsx's username-availability check, applied here
  // since load() is a shared callback rather than a single effect body.
  const loadRequestId = useRef(0);

  const load = useCallback(async () => {
    if (!supabase || !username) return;
    const thisRequest = ++loadRequestId.current;
    setIsLoading(true);
    setError(null);
    try {
      // get_profile_by_username, not a direct profiles_public query — it
      // returns no row at all if either party has blocked the other, so a
      // blocked profile hits the exact same "not found" branch below as a
      // genuinely nonexistent username. See that function's own comment.
      const { data: profileRows, error: profileError } = await supabase.rpc('get_profile_by_username', {
        p_username: username,
      });
      if (profileError) throw profileError;
      if (loadRequestId.current !== thisRequest) return;
      const profileRow = (profileRows as ProfileWithLinks[] | null)?.[0] ?? null;
      if (!profileRow) {
        setProfile(null);
        setError('This profile could not be found.');
        return;
      }
      const nextProfile = profileRow;
      setProfile(nextProfile);

      if (userId && userId !== nextProfile.id) {
        const { data: followRow, error: followError } = await supabase
          .from('follows')
          .select('status')
          .eq('follower_id', userId)
          .eq('followee_id', nextProfile.id)
          .maybeSingle();
        if (followError) throw followError;
        if (loadRequestId.current !== thisRequest) return;
        setFollowStatus((followRow?.status as FollowStatus | undefined) ?? 'none');
      } else {
        setFollowStatus('none');
      }
    } catch (err) {
      if (loadRequestId.current !== thisRequest) return;
      setError(friendlyError(err, 'Could not load this profile.'));
    } finally {
      if (loadRequestId.current === thisRequest) setIsLoading(false);
    }
  }, [username, userId]);

  useEffect(() => {
    // Deferred a microtask, not called synchronously in the effect body —
    // matches feed-context.tsx/goal-context.tsx's own established
    // pattern for the same react-hooks/set-state-in-effect rule.
    Promise.resolve().then(() => load());
  }, [load]);

  const follow = useCallback(async (): Promise<ActionResult> => {
    if (!userId || !profile) return { ok: false, error: 'Not signed in.' };
    setIsMutating(true);
    const previousStatus = followStatus;
    // Optimistic — the follows_set_initial_status trigger decides pending
    // vs accepted server-side; 'pending' is the safe optimistic guess for
    // a private account, corrected by the reload below either way.
    setFollowStatus(profile.is_private ? 'pending' : 'accepted');
    const result = await followAccount(profile.id);
    setIsMutating(false);
    if (!result.ok) {
      setFollowStatus(previousStatus);
      return result;
    }
    await load();
    return { ok: true };
  }, [profile, userId, followStatus, load, followAccount]);

  const unfollow = useCallback(async (): Promise<ActionResult> => {
    if (!userId || !profile) return { ok: false, error: 'Not signed in.' };
    setIsMutating(true);
    const previousStatus = followStatus;
    setFollowStatus('none');
    const result = await unfollowAccount(profile.id);
    setIsMutating(false);
    if (!result.ok) {
      setFollowStatus(previousStatus);
      return result;
    }
    return { ok: true };
  }, [profile, userId, followStatus, unfollowAccount]);

  return {
    profile,
    followStatus,
    isSelf: Boolean(userId && profile && userId === profile.id),
    isLoading,
    isMutating,
    error,
    refresh: load,
    follow,
    unfollow,
  };
}
