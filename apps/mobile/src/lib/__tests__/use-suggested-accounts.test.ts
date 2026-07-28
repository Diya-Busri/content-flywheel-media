/// <reference types="jest" />
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useSuggestedAccounts } from '../use-suggested-accounts';

const mockRpc = jest.fn();

jest.mock('@/lib/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => mockRpc(...args) },
}));

function fakeProfile(id: string) {
  return { id, username: `user${id}`, display_name: `User ${id}`, avatar_path: null, is_private: false };
}

beforeEach(() => {
  jest.clearAllMocks();
});

test('loads suggested accounts from the get_suggested_accounts RPC', async () => {
  mockRpc.mockResolvedValue({ data: [fakeProfile('1'), fakeProfile('2')], error: null });

  const { result } = await renderHook(() => useSuggestedAccounts());
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  expect(mockRpc).toHaveBeenCalledWith('get_suggested_accounts', { p_limit: 10 });
  expect(result.current.accounts).toHaveLength(2);
  expect(result.current.error).toBeNull();
});

test('surfaces a friendly error when the RPC fails, leaving accounts empty', async () => {
  mockRpc.mockResolvedValue({ data: null, error: { message: 'suggestions rejected' } });

  const { result } = await renderHook(() => useSuggestedAccounts());
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  expect(result.current.error).toBe('suggestions rejected');
  expect(result.current.accounts).toEqual([]);
});

test('retry refetches and clears a prior error on success', async () => {
  mockRpc
    .mockResolvedValueOnce({ data: null, error: { message: 'suggestions rejected' } })
    .mockResolvedValueOnce({ data: [fakeProfile('1')], error: null });

  const { result } = await renderHook(() => useSuggestedAccounts());
  await waitFor(() => expect(result.current.error).toBe('suggestions rejected'));

  await act(async () => result.current.retry());

  await waitFor(() => expect(result.current.accounts).toHaveLength(1));
  expect(result.current.error).toBeNull();
});
