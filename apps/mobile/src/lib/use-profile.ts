import type { Profile } from '@feedforward/shared';
import { useCallback, useEffect, useState } from 'react';

import type { ActionResult } from '@/lib/auth-context';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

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
 * state, not a shared feed-item list to keep in sync, so there's nothing
 * here that belongs in the feed provider. follow()/unfollow() are plain
 * direct `follows` table calls — the same RLS (self-only insert, either-
 * participant delete) that already backs feed-context.tsx's own
 * followUser, just not routed through it.
 */
export function useProfile(username: string | undefined) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const [profile, setProfile] = useState<Profile | null>(null);
  const [followStatus, setFollowStatus] = useState<FollowStatus>('none');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  const load = useCallback(async () => {
    if (!supabase || !username) return;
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
      const profileRow = (profileRows as Profile[] | null)?.[0] ?? null;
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
        setFollowStatus((followRow?.status as FollowStatus | undefined) ?? 'none');
      } else {
        setFollowStatus('none');
      }
    } catch (err) {
      setError(friendlyError(err, 'Could not load this profile.'));
    } finally {
      setIsLoading(false);
    }
  }, [username, userId]);

  useEffect(() => {
    // Deferred a microtask, not called synchronously in the effect body —
    // matches feed-context.tsx/goal-context.tsx's own established
    // pattern for the same react-hooks/set-state-in-effect rule.
    Promise.resolve().then(() => load());
  }, [load]);

  const follow = useCallback(async (): Promise<ActionResult> => {
    if (!supabase || !userId || !profile) return { ok: false, error: 'Not signed in.' };
    setIsMutating(true);
    const previousStatus = followStatus;
    // Optimistic — the follows_set_initial_status trigger decides pending
    // vs accepted server-side; 'pending' is the safe optimistic guess for
    // a private account, corrected by the reload below either way.
    setFollowStatus(profile.is_private ? 'pending' : 'accepted');
    const { error: insertError } = await supabase
      .from('follows')
      .insert({ follower_id: userId, followee_id: profile.id });
    setIsMutating(false);
    if (insertError) {
      setFollowStatus(previousStatus);
      return { ok: false, error: friendlyError(insertError, 'Could not follow this account.') };
    }
    await load();
    return { ok: true };
  }, [profile, userId, followStatus, load]);

  const unfollow = useCallback(async (): Promise<ActionResult> => {
    if (!supabase || !userId || !profile) return { ok: false, error: 'Not signed in.' };
    setIsMutating(true);
    const previousStatus = followStatus;
    setFollowStatus('none');
    const { error: deleteError } = await supabase
      .from('follows')
      .delete()
      .eq('follower_id', userId)
      .eq('followee_id', profile.id);
    setIsMutating(false);
    if (deleteError) {
      setFollowStatus(previousStatus);
      return { ok: false, error: friendlyError(deleteError, 'Could not update this follow.') };
    }
    return { ok: true };
  }, [profile, userId, followStatus]);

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
