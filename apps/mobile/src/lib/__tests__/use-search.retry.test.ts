/// <reference types="jest" />
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useSearch } from '../use-search';

// Frontend audit F2 (Year 1.5) — retry() re-issues the identical query
// after a failure, without the caller changing `query` itself. Uses the
// real (online-by-default) NetInfo mock wired via moduleNameMapper — see
// src/__mocks__/netinfo.js.

const mockRpc = jest.fn();

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
});

test('retry() re-runs the same query and clears a prior error on success', async () => {
  let callCount = 0;
  mockRpc.mockImplementation(async () => {
    callCount++;
    // The first search attempt's two RPC calls (search_users, search_
    // feed_items — discovery_v2 defaults off, so no third call) both
    // fail; retry()'s attempt succeeds.
    if (callCount <= 2) {
      return { data: null, error: { message: 'Network error' } };
    }
    return { data: [], error: null };
  });

  const { result } = await renderHook(() => useSearch());

  await act(async () => {
    result.current.setQuery('alice');
  });

  // The RPC layer's plain { message } object isn't an Error instance, so
  // the hook's existing catch-block behaviour (unchanged by F2) falls
  // back to its generic 'Search failed.' string — matching what a real
  // Supabase error already does today, not a new distinction this test
  // introduces.
  await waitFor(() => expect(result.current.error).toBe('Search failed.'), { timeout: 2000 });
  expect(result.current.query).toBe('alice');

  await act(async () => {
    result.current.retry();
  });

  await waitFor(() => expect(result.current.error).toBeNull(), { timeout: 2000 });
  expect(result.current.hasSearched).toBe(true);
  expect(result.current.query).toBe('alice');
});
