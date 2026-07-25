import type { Community, CommunityRole } from '@feedforward/shared';
import { useCallback, useEffect, useRef, useState } from 'react';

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
 * Join/leave/mute actions only — thin wrappers over the three existing
 * RPCs (Tasks 9.3/9.6), the same action/list split every other hook in
 * this codebase already uses (useFollowAccount, useBlockUser). Kept
 * separate from useCommunity()'s own read state so callers own their own
 * optimistic UI around these three calls.
 */
export function useCommunityActions() {
  const join = useCallback(async (communityId: string): Promise<ActionResult> => {
    if (!supabase) return { ok: false, error: 'Not signed in.' };
    const { error } = await supabase.rpc('join_community', { p_community_id: communityId });
    if (error) return { ok: false, error: friendlyError(error, 'Could not join this community.') };
    return { ok: true };
  }, []);

  const leave = useCallback(async (communityId: string): Promise<ActionResult> => {
    if (!supabase) return { ok: false, error: 'Not signed in.' };
    const { error } = await supabase.rpc('leave_community', { p_community_id: communityId });
    if (error) return { ok: false, error: friendlyError(error, 'Could not leave this community.') };
    return { ok: true };
  }, []);

  const setMute = useCallback(async (communityId: string, muted: boolean): Promise<ActionResult> => {
    if (!supabase) return { ok: false, error: 'Not signed in.' };
    const { error } = await supabase.rpc('set_community_mute', { p_community_id: communityId, p_muted: muted });
    if (error) return { ok: false, error: friendlyError(error, 'Could not update mute for this community.') };
    return { ok: true };
  }, []);

  return { join, leave, setMute };
}

export type CommunityMembershipStatus = {
  isMember: boolean;
  role: CommunityRole | null;
  isMuted: boolean;
};

/**
 * One community's own detail-screen data: its metadata (direct read —
 * communities has no dedicated single-lookup RPC, same posture
 * use-profile.ts's own direct `follows` read takes where no RPC exists),
 * the owner's display fields (a second, separate profiles_public read —
 * community_members has no join to profiles built in), the caller's own
 * membership/mute status (a direct community_members read scoped to
 * auth.uid() — returns zero rows whether the caller was never a member or
 * RLS denies it, both correctly resolve to "not a member"), and a member
 * count (a second community_members query, count-only — deliberately not
 * a roster: Task 9.8 does not list members, see that task's own scope
 * note). Community_members' own SELECT policy is member-and-not-blocked
 * only (Task 9.7), so a blocked-either-direction pair never inflates or
 * corrupts this count from either side's perspective — each side simply
 * can't see the other's row, exactly as approved.
 */
export function useCommunity(communityId: string | undefined) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const { join, leave, setMute } = useCommunityActions();

  const [community, setCommunity] = useState<Community | null>(null);
  const [ownerName, setOwnerName] = useState<string | null>(null);
  const [membership, setMembership] = useState<CommunityMembershipStatus>({
    isMember: false,
    role: null,
    isMuted: false,
  });
  const [memberCount, setMemberCount] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  // F9 (Year 1.5 frontend audit) — same request-token race guard as
  // useProfile's own load(): prevents a stale response from overwriting a
  // fresher one if communityId changes while a previous load() is still
  // in flight.
  const loadRequestId = useRef(0);

  const load = useCallback(async () => {
    if (!supabase || !communityId) return;
    const thisRequest = ++loadRequestId.current;
    setIsLoading(true);
    setError(null);
    try {
      const { data: communityRow, error: communityError } = await supabase
        .from('communities')
        .select('*')
        .eq('id', communityId)
        .maybeSingle();
      if (communityError) throw communityError;
      if (loadRequestId.current !== thisRequest) return;
      if (!communityRow) {
        setCommunity(null);
        setError('This community could not be found.');
        return;
      }
      const nextCommunity = communityRow as Community;
      setCommunity(nextCommunity);

      const { data: ownerRow } = await supabase
        .from('profiles_public')
        .select('display_name, username')
        .eq('id', nextCommunity.owner_id)
        .maybeSingle();
      if (loadRequestId.current !== thisRequest) return;
      setOwnerName((ownerRow?.display_name as string | undefined) ?? (ownerRow?.username as string | undefined) ?? null);

      const { count } = await supabase
        .from('community_members')
        .select('user_id', { count: 'exact', head: true })
        .eq('community_id', communityId);
      if (loadRequestId.current !== thisRequest) return;
      setMemberCount(count ?? null);

      if (userId) {
        const { data: ownRow } = await supabase
          .from('community_members')
          .select('role, muted_at')
          .eq('community_id', communityId)
          .eq('user_id', userId)
          .maybeSingle();
        if (loadRequestId.current !== thisRequest) return;
        setMembership({
          isMember: Boolean(ownRow),
          role: (ownRow?.role as CommunityRole | undefined) ?? null,
          isMuted: Boolean(ownRow?.muted_at),
        });
      } else {
        setMembership({ isMember: false, role: null, isMuted: false });
      }
    } catch (err) {
      if (loadRequestId.current !== thisRequest) return;
      setError(friendlyError(err, 'Could not load this community.'));
    } finally {
      if (loadRequestId.current === thisRequest) setIsLoading(false);
    }
  }, [communityId, userId]);

  useEffect(() => {
    Promise.resolve().then(() => load());
  }, [load]);

  const doJoin = useCallback(async (): Promise<ActionResult> => {
    if (!communityId) return { ok: false, error: 'Not signed in.' };
    setIsMutating(true);
    const previous = membership;
    // Optimistic — a fresh join is always the 'member' role; leave_community
    // guarantees join never targets an existing membership row (idempotent
    // on the server), so there is no ambiguity to guess around here.
    setMembership({ isMember: true, role: 'member', isMuted: false });
    setMemberCount((count) => (count === null ? count : count + 1));
    const result = await join(communityId);
    setIsMutating(false);
    if (!result.ok) {
      setMembership(previous);
      setMemberCount((count) => (count === null ? count : count - 1));
      return result;
    }
    return { ok: true };
  }, [communityId, join, membership]);

  const doLeave = useCallback(async (): Promise<ActionResult> => {
    if (!communityId) return { ok: false, error: 'Not signed in.' };
    setIsMutating(true);
    const previous = membership;
    setMembership({ isMember: false, role: null, isMuted: false });
    setMemberCount((count) => (count === null ? count : count - 1));
    const result = await leave(communityId);
    setIsMutating(false);
    if (!result.ok) {
      setMembership(previous);
      setMemberCount((count) => (count === null ? count : count + 1));
      return result;
    }
    return { ok: true };
  }, [communityId, leave, membership]);

  const doSetMute = useCallback(
    async (muted: boolean): Promise<ActionResult> => {
      if (!communityId) return { ok: false, error: 'Not signed in.' };
      setIsMutating(true);
      const previous = membership;
      setMembership((prev) => ({ ...prev, isMuted: muted }));
      const result = await setMute(communityId, muted);
      setIsMutating(false);
      if (!result.ok) {
        setMembership(previous);
        return result;
      }
      return { ok: true };
    },
    [communityId, setMute, membership]
  );

  return {
    community,
    ownerName,
    membership,
    memberCount,
    isLoading,
    isMutating,
    error,
    refresh: load,
    join: doJoin,
    leave: doLeave,
    setMute: doSetMute,
  };
}

export type MyCommunity = Community & { role: CommunityRole };

/**
 * The caller's own community list — communities_members filtered to
 * auth.uid(), joined client-side to communities (no RPC exists for this
 * either). Backs both my-communities.tsx and create/post.tsx's own
 * "which community am I posting to" context lookup.
 */
export function useMyCommunities() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const [communities, setCommunities] = useState<MyCommunity[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!supabase || !userId) {
      setCommunities([]);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const { data: membershipRows, error: membershipError } = await supabase
        .from('community_members')
        .select('community_id, role')
        .eq('user_id', userId);
      if (membershipError) throw membershipError;

      const rows = (membershipRows as { community_id: string; role: CommunityRole }[] | null) ?? [];
      if (rows.length === 0) {
        setCommunities([]);
        return;
      }

      const { data: communityRows, error: communitiesError } = await supabase
        .from('communities')
        .select('*')
        .in('id', rows.map((r) => r.community_id));
      if (communitiesError) throw communitiesError;

      const roleByCommunityId = new Map(rows.map((r) => [r.community_id, r.role]));
      const merged = ((communityRows as Community[] | null) ?? [])
        .map((c) => ({ ...c, role: roleByCommunityId.get(c.id) ?? 'member' }))
        .sort((a, b) => a.name.localeCompare(b.name));
      setCommunities(merged);
    } catch (err) {
      setError(friendlyError(err, 'Could not load your communities.'));
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    Promise.resolve().then(() => refresh());
  }, [refresh]);

  return { communities, isLoading, error, refresh };
}

/**
 * Communities a given user owns that a given viewer hasn't already
 * joined — a pure community-domain primitive, no awareness of polls or
 * any other feature that might call it. Originally built for the poll
 * community-invitation prompt (Phase 10, Task 10.5), then split out of
 * that feature's own logic on review: the "should we even suggest
 * anything" business rule (was this triggered by a qualifying event)
 * belongs to whichever feature triggers the suggestion, not to this
 * module — see use-polls.ts's getPollCommunityInvitation() for that
 * feature's own rule, which calls this function rather than duplicating
 * its query logic. Deliberately zero new schema and zero new RPC:
 * community_members' own roster is deliberately member-only (Task
 * 9.2/9.7), but communities.owner_id has been fully public since Task
 * 9.1 (`using (true)`), so "communities this person owns" needs no
 * elevation at all — two plain, already-correctly-RLS-scoped reads, the
 * same direct-table-query pattern useCommunity()/useMyCommunities()
 * already use. Returns [] for no owned communities or no signed-in
 * client — never throws for that case, since "nothing to suggest" is a
 * normal, expected outcome, not a failure.
 */
export async function getCommunitiesOwnedByNotYetJoined(ownerId: string, viewerId: string): Promise<Community[]> {
  if (!supabase) return [];

  const { data: ownedCommunities, error: ownedError } = await supabase
    .from('communities')
    .select('*')
    .eq('owner_id', ownerId);
  if (ownedError || !ownedCommunities || ownedCommunities.length === 0) return [];

  const { data: existingMemberships } = await supabase
    .from('community_members')
    .select('community_id')
    .eq('user_id', viewerId)
    .in(
      'community_id',
      ownedCommunities.map((c) => c.id)
    );
  const alreadyMemberIds = new Set(((existingMemberships as { community_id: string }[] | null) ?? []).map((m) => m.community_id));

  return (ownedCommunities as Community[]).filter((c) => !alreadyMemberIds.has(c.id));
}
