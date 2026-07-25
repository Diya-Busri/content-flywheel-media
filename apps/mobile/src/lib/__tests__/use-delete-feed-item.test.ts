/// <reference types="jest" />
import { renderHook } from '@testing-library/react-native';

import { useDeleteFeedItem } from '../use-delete-feed-item';

const mockRpc = jest.fn();

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
});

test('calls delete_feed_item with the given id', async () => {
  mockRpc.mockResolvedValue({ error: null });
  const { result } = await renderHook(() => useDeleteFeedItem());

  const outcome = await result.current.deleteFeedItem('item-1');

  expect(mockRpc).toHaveBeenCalledWith('delete_feed_item', { p_feed_item_id: 'item-1' });
  expect(outcome).toEqual({ ok: true });
});

test('a failed RPC surfaces a friendly error', async () => {
  mockRpc.mockResolvedValue({ error: { message: 'boom' } });
  const { result } = await renderHook(() => useDeleteFeedItem());

  const outcome = await result.current.deleteFeedItem('item-1');

  expect(outcome).toEqual({ ok: false, error: 'boom' });
});
