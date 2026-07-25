/// <reference types="jest" />
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useProfile } from '../use-profile';

// F9 (Year 1.5 frontend audit) — no test existed for this hook before F9.
// Proves the request-token guard added to load(): a slower, older
// response (for the username this hook was first asked to load) must
// never overwrite a faster, newer one (for the username it was then
// asked to load instead).

const mockRpc = jest.fn();

jest.mock('@/lib/auth-context', () => ({
  // No session — skips the follows-lookup branch entirely, which isn't
  // this test's concern.
  useAuth: () => ({ session: null }),
}));

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));

jest.mock('@/lib/use-follow', () => ({
  useFollowAccount: () => ({ follow: jest.fn(), unfollow: jest.fn() }),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

function profileRow(username: string) {
  return {
    id: `${username}-id`,
    username,
    display_name: username,
    bio: null,
    avatar_path: null,
    is_private: false,
    created_at: 't0',
    banner_path: null,
    brand_logo_path: null,
    account_mode: 'personal',
    links: [],
  };
}

test('a stale response for a superseded username is discarded', async () => {
  let resolveAlice!: () => void;
  const deferredAlice = new Promise<void>((resolve) => {
    resolveAlice = resolve;
  });

  mockRpc.mockImplementation(async (_fn: string, args: { p_username: string }) => {
    if (args.p_username === 'alice') {
      await deferredAlice;
      return { data: [profileRow('alice')], error: null };
    }
    return { data: [profileRow('bob')], error: null };
  });

  const { result, rerender } = await renderHook(({ username }: { username: string }) => useProfile(username), {
    initialProps: { username: 'alice' },
  });

  // alice's load() is now in flight, stalled on deferredAlice.
  await rerender({ username: 'bob' });
  // bob's load() starts and resolves immediately (not stalled).
  await waitFor(() => expect(result.current.profile?.username).toBe('bob'));

  // Now let alice's stale response resolve.
  await act(async () => {
    resolveAlice();
    await deferredAlice;
  });

  expect(result.current.profile?.username).toBe('bob');
});
