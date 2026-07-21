import type { BlockedAccount } from '@feedforward/shared';
import { useCallback, useEffect, useState } from 'react';

import type { ActionResult } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

/**
 * Block/unblock actions only — block_user()/unblock_user() are the sole
 * write path onto blocks (see that migration's comment), so this hook is a
 * thin wrapper over the two RPCs, not a table mutation. Kept separate from
 * useProfile() the same way every other action hook in this codebase is
 * kept separate from its screen's own read hook.
 */
export function useBlockUser() {
  const blockUser = useCallback(async (blockedId: string): Promise<ActionResult> => {
    if (!supabase) return { ok: false, error: 'Not signed in.' };
    const { error } = await supabase.rpc('block_user', { p_blocked_id: blockedId });
    if (error) return { ok: false, error: friendlyError(error, 'Could not block this account.') };
    return { ok: true };
  }, []);

  const unblockUser = useCallback(async (blockedId: string): Promise<ActionResult> => {
    if (!supabase) return { ok: false, error: 'Not signed in.' };
    const { error } = await supabase.rpc('unblock_user', { p_blocked_id: blockedId });
    if (error) return { ok: false, error: friendlyError(error, 'Could not unblock this account.') };
    return { ok: true };
  }, []);

  return { blockUser, unblockUser };
}

/**
 * The caller's own blocked-accounts list — the one place "who have I
 * blocked" is ever surfaced, and only to the blocker (get_blocked_accounts
 * is self-scoped). Unblocking here is the only way to unblock at all: a
 * blocked-either-direction profile can no longer be opened to find an
 * unblock action on it (see get_profile_by_username's own comment).
 */
export function useBlockedAccounts() {
  const [accounts, setAccounts] = useState<BlockedAccount[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { unblockUser } = useBlockUser();

  const refresh = useCallback(async () => {
    if (!supabase) return;
    setIsLoading(true);
    setError(null);
    const { data, error: fetchError } = await supabase.rpc('get_blocked_accounts');
    if (fetchError) {
      setError(friendlyError(fetchError, 'Could not load your blocked accounts.'));
      setIsLoading(false);
      return;
    }
    setAccounts((data as BlockedAccount[] | null) ?? []);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    Promise.resolve().then(() => refresh());
  }, [refresh]);

  const unblock = useCallback(
    async (blockedId: string): Promise<ActionResult> => {
      const previous = accounts;
      setAccounts((prev) => prev.filter((a) => a.id !== blockedId));
      const result = await unblockUser(blockedId);
      if (!result.ok) {
        setAccounts(previous);
      }
      return result;
    },
    [accounts, unblockUser]
  );

  return { accounts, isLoading, error, refresh, unblock };
}
