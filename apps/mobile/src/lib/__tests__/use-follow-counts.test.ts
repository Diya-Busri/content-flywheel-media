/// <reference types="jest" />
import { renderHook, waitFor } from '@testing-library/react-native';

import { useFollowCounts } from '../use-follow-counts';

// F10 (Launch Blocker 2) — the sole client call site for get_follow_counts,
// reused identically by both (tabs)/profile.tsx and profile/[username].tsx.

const mockRpc = jest.fn();

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
});

test('fetches get_follow_counts for the given user id on mount', async () => {
  mockRpc.mockResolvedValue({ data: [{ follower_count: 3, following_count: 5 }], error: null });

  const { result } = await renderHook(() => useFollowCounts('user-1'));

  await waitFor(() => expect(result.current.isLoading).toBe(false));

  expect(mockRpc).toHaveBeenCalledWith('get_follow_counts', { p_user_id: 'user-1' });
  expect(result.current.followerCount).toBe(3);
  expect(result.current.followingCount).toBe(5);
  expect(result.current.error).toBeNull();
});

test('a blocked pair (no row returned) surfaces as null counts, not an error', async () => {
  mockRpc.mockResolvedValue({ data: [], error: null });

  const { result } = await renderHook(() => useFollowCounts('user-1'));

  await waitFor(() => expect(result.current.isLoading).toBe(false));

  expect(result.current.followerCount).toBeNull();
  expect(result.current.followingCount).toBeNull();
  expect(result.current.error).toBeNull();
});

test('a failed fetch sets a friendly error and leaves counts null', async () => {
  mockRpc.mockResolvedValue({ data: null, error: { message: 'boom' } });

  const { result } = await renderHook(() => useFollowCounts('user-1'));

  await waitFor(() => expect(result.current.isLoading).toBe(false));

  expect(result.current.error).toBe('boom');
  expect(result.current.followerCount).toBeNull();
});

test('a null userId never calls the RPC', async () => {
  const { result } = await renderHook(() => useFollowCounts(null));

  await waitFor(() => expect(result.current.isLoading).toBe(false));

  expect(mockRpc).not.toHaveBeenCalled();
});

test('refresh() re-issues the fetch', async () => {
  mockRpc.mockResolvedValue({ data: [{ follower_count: 1, following_count: 1 }], error: null });
  const { result } = await renderHook(() => useFollowCounts('user-1'));
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  mockRpc.mockResolvedValue({ data: [{ follower_count: 2, following_count: 1 }], error: null });
  await result.current.refresh();

  await waitFor(() => expect(result.current.followerCount).toBe(2));
  expect(mockRpc).toHaveBeenCalledTimes(2);
});
