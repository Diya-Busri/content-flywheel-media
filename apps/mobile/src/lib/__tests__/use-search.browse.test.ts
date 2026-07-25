/// <reference types="jest" />
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useSearch } from '../use-search';

// F10 (Launch Blocker 1) — the pre-query browse list: fetched once on
// mount via get_opportunity_feed, scoped to the five kinds that never
// reach Home (recommendation/opportunity/help_request/poll/offer).
// Entirely independent of the query-driven search state/effect covered
// by use-search.retry.test.ts and use-search.offline.test.ts.

const mockRpc = jest.fn();

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));

jest.mock('@/lib/feed-item-mapping', () => ({
  mapRpcRowToFeedItem: (row: unknown) => row,
  resolveMediaUrls: async (items: unknown) => items,
}));

const BROWSE_ROW = { id: 'opp-1', kind: 'opportunity' };

beforeEach(() => {
  jest.clearAllMocks();
});

test('fetches get_opportunity_feed on mount with only the five non-Home kinds', async () => {
  mockRpc.mockResolvedValue({ data: [BROWSE_ROW], error: null });

  const { result } = await renderHook(() => useSearch());

  await waitFor(() => expect(result.current.isBrowseLoading).toBe(false));

  expect(mockRpc).toHaveBeenCalledWith('get_opportunity_feed', {
    p_cursor_page_rank: null,
    p_limit: 20,
    p_kinds: ['recommendation', 'opportunity', 'help_request', 'poll', 'offer'],
  });
  expect(result.current.browseItems).toEqual([BROWSE_ROW]);
  expect(result.current.hasBrowsed).toBe(true);
  expect(result.current.browseError).toBeNull();
});

test('a failed browse fetch sets a friendly error', async () => {
  mockRpc.mockResolvedValue({ data: null, error: { message: 'boom' } });

  const { result } = await renderHook(() => useSearch());

  await waitFor(() => expect(result.current.isBrowseLoading).toBe(false));

  expect(result.current.browseError).toBe('boom');
  expect(result.current.browseItems).toEqual([]);
});

test('retryBrowse() re-issues the fetch and can clear a prior error', async () => {
  mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
  const { result } = await renderHook(() => useSearch());
  await waitFor(() => expect(result.current.browseError).toBe('boom'));

  mockRpc.mockResolvedValueOnce({ data: [BROWSE_ROW], error: null });
  await act(async () => {
    result.current.retryBrowse();
  });

  await waitFor(() => expect(result.current.browseError).toBeNull());
  expect(result.current.browseItems).toEqual([BROWSE_ROW]);
  expect(mockRpc).toHaveBeenCalledTimes(2);
});

test('the browse fetch never touches search state', async () => {
  mockRpc.mockResolvedValue({ data: [BROWSE_ROW], error: null });
  const { result } = await renderHook(() => useSearch());
  await waitFor(() => expect(result.current.isBrowseLoading).toBe(false));

  expect(result.current.query).toBe('');
  expect(result.current.content).toEqual([]);
  expect(result.current.hasSearched).toBe(false);
});
