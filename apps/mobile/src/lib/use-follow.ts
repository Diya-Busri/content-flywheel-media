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

/**
 * Follow/unfollow actions only — a thin wrapper over direct `follows` table
 * writes (self-only insert, either-participant delete; the RLS/trigger
 * behavior this table has always had, including follows_set_initial_status
 * deciding pending vs accepted server-side). Kept separate from any
 * caller's own read/list state, the same way useBlockUser() is kept
 * separate from useBlockedAccounts() — callers own their own optimistic UI
 * around these two calls. This is the single implementation both
 * feed-context.tsx's suggested-accounts flow and use-profile.ts's
 * profile-screen follow/unfollow route through.
 */
export function useFollowAccount() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const follow = useCallback(
    async (followeeId: string): Promise<ActionResult> => {
      if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
      const { error } = await supabase.from('follows').insert({ follower_id: userId, followee_id: followeeId });
      if (error) return { ok: false, error: friendlyError(error, 'Could not follow this account.') };
      return { ok: true };
    },
    [userId]
  );

  const unfollow = useCallback(
    async (followeeId: string): Promise<ActionResult> => {
      if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
      const { error } = await supabase.from('follows').delete().eq('follower_id', userId).eq('followee_id', followeeId);
      if (error) return { ok: false, error: friendlyError(error, 'Could not update this follow.') };
      return { ok: true };
    },
    [userId]
  );

  return { follow, unfollow };
}
