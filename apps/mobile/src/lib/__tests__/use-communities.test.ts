/// <reference types="jest" />
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { getCommunitiesOwnedByNotYetJoined, useCommunity, useCommunityActions, useMyCommunities } from '../use-communities';

const mockRpc = jest.fn();
const mockFrom = jest.fn();

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ session: { user: { id: 'user-1' } } }),
}));

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('useCommunityActions', () => {
  test('join calls join_community with the given id', async () => {
    mockRpc.mockResolvedValue({ error: null });
    const { result } = await renderHook(() => useCommunityActions());
    const outcome = await result.current.join('community-1');
    expect(mockRpc).toHaveBeenCalledWith('join_community', { p_community_id: 'community-1' });
    expect(outcome).toEqual({ ok: true });
  });

  test('leave calls leave_community with the given id', async () => {
    mockRpc.mockResolvedValue({ error: null });
    const { result } = await renderHook(() => useCommunityActions());
    const outcome = await result.current.leave('community-1');
    expect(mockRpc).toHaveBeenCalledWith('leave_community', { p_community_id: 'community-1' });
    expect(outcome).toEqual({ ok: true });
  });

  test('setMute calls set_community_mute with the given id and flag', async () => {
    mockRpc.mockResolvedValue({ error: null });
    const { result } = await renderHook(() => useCommunityActions());
    const outcome = await result.current.setMute('community-1', true);
    expect(mockRpc).toHaveBeenCalledWith('set_community_mute', { p_community_id: 'community-1', p_muted: true });
    expect(outcome).toEqual({ ok: true });
  });

  test('a failed RPC surfaces a friendly error', async () => {
    mockRpc.mockResolvedValue({ error: { message: 'You must be a member of this community.' } });
    const { result } = await renderHook(() => useCommunityActions());
    const outcome = await result.current.join('community-1');
    expect(outcome).toEqual({ ok: false, error: 'You must be a member of this community.' });
  });
});

// Builds a query-builder mock whose .select()/.eq()/.in() chain resolves to
// `result` on await, and reports its own `count` when configured — same
// shape use-like-bookmark.test.ts's own mockTable() helper uses.
type MockQueryResult = { data?: unknown; error?: unknown; count?: number | null };

function mockQuery(result: MockQueryResult) {
  const chain: Record<string, jest.Mock> & { then?: unknown } = {};
  chain.select = jest.fn().mockReturnValue(chain);
  chain.eq = jest.fn().mockReturnValue(chain);
  chain.in = jest.fn().mockReturnValue(chain);
  chain.maybeSingle = jest.fn().mockResolvedValue(result);
  // Awaiting the chain itself (no .maybeSingle()) resolves the same way —
  // covers the plain list queries (communities .in(), community_members
  // .eq() without .maybeSingle()) and the head-count query. Typed loosely
  // (a mock-only concern) since a real PostgrestFilterBuilder's full
  // thenable signature isn't worth reproducing here.
  chain.then = (onFulfilled: (value: MockQueryResult) => unknown) => Promise.resolve(result).then(onFulfilled);
  return chain;
}

describe('useCommunity', () => {
  const community = {
    id: 'community-1',
    name: 'Indie Hackers',
    slug: 'indie-hackers',
    description: null,
    owner_id: 'owner-1',
    created_at: 't',
    updated_at: 't',
  };

  const DEFAULT_OWN_ROW = { role: 'member', muted_at: null };

  // 'ownRow' in overrides, not `overrides?.ownRow ?? default` — the latter
  // can't distinguish "explicitly passed null" (not a member) from "not
  // passed at all" (use the default), since ?? treats both the same way.
  function setUpLoad(overrides?: { ownRow?: { role: string; muted_at: string | null } | null }) {
    const ownRow = overrides && 'ownRow' in overrides ? overrides.ownRow : DEFAULT_OWN_ROW;
    mockFrom.mockImplementation((table: string) => {
      if (table === 'communities') return mockQuery({ data: community, error: null });
      if (table === 'profiles_public') return mockQuery({ data: { display_name: 'Owner Name', username: 'owner' }, error: null });
      if (table === 'community_members') {
        // First call (member count) awaits the chain directly; second call
        // (own membership) uses .maybeSingle(). Both share the same mock
        // shape, so the count-vs-row distinction is driven by which
        // resolution path the test's calling code actually invokes.
        return mockQuery({ count: 3, data: ownRow, error: null });
      }
      throw new Error(`unexpected table ${table}`);
    });
  }

  test('loads community metadata, owner name, member count, and own membership', async () => {
    setUpLoad();
    const { result } = await renderHook(() => useCommunity('community-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.community).toEqual(community);
    expect(result.current.ownerName).toBe('Owner Name');
    expect(result.current.memberCount).toBe(3);
    expect(result.current.membership).toEqual({ isMember: true, role: 'member', isMuted: false });
  });

  test('a nonexistent community surfaces a not-found error', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'communities') return mockQuery({ data: null, error: null });
      return mockQuery({ data: null, error: null });
    });
    const { result } = await renderHook(() => useCommunity('missing'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.community).toBeNull();
    expect(result.current.error).toBe('This community could not be found.');
  });

  test('join() is optimistic and rolls back on failure', async () => {
    setUpLoad({ ownRow: null });
    const { result } = await renderHook(() => useCommunity('community-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.membership.isMember).toBe(false);

    mockRpc.mockResolvedValue({ error: { message: 'boom' } });
    let outcome: { ok: boolean };
    await act(async () => {
      outcome = await result.current.join();
    });

    expect(outcome!).toEqual({ ok: false, error: 'boom' });
    expect(result.current.membership).toEqual({ isMember: false, role: null, isMuted: false });
  });

  test('leave() is optimistic and rolls back on failure', async () => {
    setUpLoad({ ownRow: { role: 'member', muted_at: null } });
    const { result } = await renderHook(() => useCommunity('community-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.membership.isMember).toBe(true);

    mockRpc.mockResolvedValue({ error: { message: 'boom' } });
    let outcome: { ok: boolean };
    await act(async () => {
      outcome = await result.current.leave();
    });

    expect(outcome!).toEqual({ ok: false, error: 'boom' });
    expect(result.current.membership).toEqual({ isMember: true, role: 'member', isMuted: false });
  });

  test('setMute() is optimistic and rolls back on failure', async () => {
    setUpLoad({ ownRow: { role: 'member', muted_at: null } });
    const { result } = await renderHook(() => useCommunity('community-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.membership.isMuted).toBe(false);

    mockRpc.mockResolvedValue({ error: { message: 'boom' } });
    let outcome: { ok: boolean };
    await act(async () => {
      outcome = await result.current.setMute(true);
    });

    expect(outcome!).toEqual({ ok: false, error: 'boom' });
    expect(result.current.membership.isMuted).toBe(false);
  });

  // F9 (Year 1.5 frontend audit) — proves the request-token guard added to
  // load(): a slower, older response (for the community this hook was
  // first asked to load) must never overwrite a faster, newer one (for
  // the community it was then asked to load instead).
  test('a stale response for a superseded communityId is discarded', async () => {
    const communityA = { ...community, id: 'community-a', name: 'Community A' };
    const communityB = { ...community, id: 'community-b', name: 'Community B' };

    let resolveA!: () => void;
    const deferredA = new Promise<void>((resolve) => {
      resolveA = resolve;
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === 'communities') {
        return {
          select: () => ({
            eq: (_col: string, id: string) => ({
              maybeSingle: async () => {
                if (id === 'community-a') {
                  await deferredA;
                  return { data: communityA, error: null };
                }
                return { data: communityB, error: null };
              },
            }),
          }),
        };
      }
      if (table === 'profiles_public') {
        return mockQuery({ data: { display_name: 'Owner', username: 'owner' }, error: null });
      }
      if (table === 'community_members') return mockQuery({ count: 0, data: null, error: null });
      throw new Error(`unexpected table ${table}`);
    });

    const { result, rerender } = await renderHook(({ id }: { id: string }) => useCommunity(id), {
      initialProps: { id: 'community-a' },
    });

    // community-a's load() is now in flight, stalled on deferredA.
    await rerender({ id: 'community-b' });
    // community-b's load() starts and resolves immediately (not stalled).
    await waitFor(() => expect(result.current.community?.id).toBe('community-b'));

    // Now let community-a's stale response resolve.
    await act(async () => {
      resolveA();
      await deferredA;
    });

    expect(result.current.community?.id).toBe('community-b');
  });
});

describe('useMyCommunities', () => {
  test('merges membership role into each community and sorts by name', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'community_members') {
        return mockQuery({
          data: [
            { community_id: 'c2', role: 'member' },
            { community_id: 'c1', role: 'owner' },
          ],
          error: null,
        });
      }
      if (table === 'communities') {
        return mockQuery({
          data: [
            { id: 'c1', name: 'Zebras', slug: 'zebras', description: null, owner_id: 'user-1', created_at: 't', updated_at: 't' },
            { id: 'c2', name: 'Apples', slug: 'apples', description: null, owner_id: 'owner-2', created_at: 't', updated_at: 't' },
          ],
          error: null,
        });
      }
      throw new Error(`unexpected table ${table}`);
    });

    const { result } = await renderHook(() => useMyCommunities());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.communities.map((c: { name: string }) => c.name)).toEqual(['Apples', 'Zebras']);
    expect(result.current.communities.find((c: { id: string }) => c.id === 'c1')?.role).toBe('owner');
    expect(result.current.communities.find((c: { id: string }) => c.id === 'c2')?.role).toBe('member');
  });

  test('no memberships short-circuits without querying communities', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'community_members') return mockQuery({ data: [], error: null });
      throw new Error(`unexpected table ${table}`);
    });

    const { result } = await renderHook(() => useMyCommunities());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.communities).toEqual([]);
    expect(mockFrom).not.toHaveBeenCalledWith('communities');
  });
});

describe('getCommunitiesOwnedByNotYetJoined', () => {
  const ownedCommunity = {
    id: 'c1',
    name: 'Indie Hackers',
    slug: 'indie-hackers',
    description: null,
    owner_id: 'author-1',
    created_at: 't',
    updated_at: 't',
  };

  test('an owned, not-yet-joined community is returned', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'communities') return mockQuery({ data: [ownedCommunity], error: null });
      if (table === 'community_members') return mockQuery({ data: [], error: null });
      throw new Error(`unexpected table ${table}`);
    });

    const result = await getCommunitiesOwnedByNotYetJoined('author-1', 'viewer-1');
    expect(result).toEqual([ownedCommunity]);
  });

  test('a community the viewer already belongs to is excluded', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'communities') return mockQuery({ data: [ownedCommunity], error: null });
      if (table === 'community_members') return mockQuery({ data: [{ community_id: 'c1' }], error: null });
      throw new Error(`unexpected table ${table}`);
    });

    const result = await getCommunitiesOwnedByNotYetJoined('author-1', 'viewer-1');
    expect(result).toEqual([]);
  });

  test('an owner with no communities yields [] and never queries membership', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'communities') return mockQuery({ data: [], error: null });
      throw new Error(`unexpected table ${table}`);
    });

    const result = await getCommunitiesOwnedByNotYetJoined('author-1', 'viewer-1');
    expect(result).toEqual([]);
    expect(mockFrom).not.toHaveBeenCalledWith('community_members');
  });

  test('has no awareness of poll response types — takes only owner and viewer ids', () => {
    expect(getCommunitiesOwnedByNotYetJoined.length).toBe(2);
  });
});
