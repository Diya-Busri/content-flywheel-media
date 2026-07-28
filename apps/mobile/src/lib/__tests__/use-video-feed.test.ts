/// <reference types="jest" />
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { resetLikeWriteFailedAlertForTests } from '../notify-like-failed';
import { useVideoFeed } from '../use-video-feed';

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

jest.mock('@/lib/feed-item-mapping', () => ({
  mapRpcRowToFeedItem: (row: unknown) => row,
  resolveMediaUrls: async (items: unknown) => items,
}));

function fakeVideoRow(id: string, seq: number, overrides: Record<string, unknown> = {}) {
  return {
    id,
    kind: 'post',
    post: {
      id,
      author_id: 'author-1',
      format: 'video',
      caption: null,
      status: 'published',
      like_count: 5,
      comment_count: 0,
      bookmark_count: 2,
      repost_count: 0,
      share_count: 0,
      seq,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      liked: false,
      bookmarked: false,
      author: { id: 'author-1', username: 'author', display_name: 'Author', avatar_path: null, is_private: false },
      media: [],
      ...overrides,
    },
    seq,
  };
}

function mockTable() {
  const eqChain = { eq: jest.fn() };
  eqChain.eq.mockReturnValue(eqChain);
  const table = {
    insert: jest.fn().mockResolvedValue({ data: {}, error: null }),
    delete: jest.fn().mockReturnValue(eqChain),
  };
  return { table, eqChain };
}

beforeEach(() => {
  jest.clearAllMocks();
});

test('loads the first page on mount', async () => {
  mockRpc.mockResolvedValue({ data: [fakeVideoRow('v1', 3), fakeVideoRow('v2', 2)], error: null });

  const { result } = await renderHook(() => useVideoFeed());
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  expect(mockRpc).toHaveBeenCalledWith('get_video_feed', { p_cursor_seq: null, p_limit: 20 });
  expect(result.current.items.map((p) => p.id)).toEqual(['v1', 'v2']);
  expect(result.current.error).toBeNull();
});

test('a failed initial load surfaces an error and leaves items empty', async () => {
  mockRpc.mockResolvedValue({ data: null, error: { message: 'boom' } });

  const { result } = await renderHook(() => useVideoFeed());
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  expect(result.current.items).toEqual([]);
  expect(result.current.error).toBe('boom');
});

test('loadMore appends a deduplicated next page using the last seq as cursor', async () => {
  mockRpc.mockResolvedValueOnce({
    data: Array.from({ length: 20 }, (_, i) => fakeVideoRow(`v${20 - i}`, 20 - i)),
    error: null,
  });
  const { result } = await renderHook(() => useVideoFeed());
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(result.current.hasMore).toBe(true);

  mockRpc.mockResolvedValueOnce({ data: [fakeVideoRow('v0', 0)], error: null });
  await act(async () => {
    await result.current.loadMore();
  });

  expect(mockRpc).toHaveBeenLastCalledWith('get_video_feed', { p_cursor_seq: 1, p_limit: 20 });
  expect(result.current.items.map((p) => p.id)).toContain('v0');
  expect(result.current.items).toHaveLength(21);
  expect(result.current.hasMore).toBe(false);
});

test('refresh replaces items outright rather than merging with the stale tail', async () => {
  mockRpc.mockResolvedValueOnce({ data: [fakeVideoRow('v1', 5)], error: null });
  const { result } = await renderHook(() => useVideoFeed());
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  mockRpc.mockResolvedValueOnce({ data: [fakeVideoRow('v2', 9)], error: null });
  await act(async () => {
    await result.current.refresh();
  });

  expect(result.current.items.map((p) => p.id)).toEqual(['v2']);
});

test('a failed loadMore keeps existing items visible', async () => {
  // A full page (rawCount === PAGE_SIZE) so hasMore is true and loadMore
  // actually issues its RPC call rather than short-circuiting on the
  // hasMore guard.
  mockRpc.mockResolvedValueOnce({
    data: Array.from({ length: 20 }, (_, i) => fakeVideoRow(`v${20 - i}`, 20 - i)),
    error: null,
  });
  const { result } = await renderHook(() => useVideoFeed());
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'load more failed' } });
  await act(async () => {
    await result.current.loadMore();
  });

  expect(result.current.items).toHaveLength(20);
  expect(result.current.error).toBe('load more failed');
});

test('toggleLike applies optimistically and remains applied on success', async () => {
  mockRpc.mockResolvedValue({ data: [fakeVideoRow('v1', 1)], error: null });
  const { table } = mockTable();
  mockFrom.mockReturnValue(table);
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

  const { result } = await renderHook(() => useVideoFeed());
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  await act(async () => {
    await result.current.toggleLike('v1');
  });

  expect(result.current.items[0].liked).toBe(true);
  expect(result.current.items[0].like_count).toBe(6);
  expect(mockFrom).toHaveBeenCalledWith('likes');
  expect(table.insert).toHaveBeenCalledWith({ post_id: 'v1', user_id: 'user-1' });
  // A successful like never surfaces the failure alert.
  expect(alertSpy).not.toHaveBeenCalled();
});

test('toggleLike rolls back on failure and surfaces a single alert', async () => {
  resetLikeWriteFailedAlertForTests();
  mockRpc.mockResolvedValue({ data: [fakeVideoRow('v1', 1)], error: null });
  const { table } = mockTable();
  table.insert.mockResolvedValueOnce({ data: null, error: { message: 'like rejected' } });
  mockFrom.mockReturnValue(table);
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

  const { result } = await renderHook(() => useVideoFeed());
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  const outcome = await act(async () => result.current.toggleLike('v1'));

  // Rollback unchanged.
  expect(result.current.items[0].liked).toBe(false);
  expect(result.current.items[0].like_count).toBe(5);
  expect(outcome).toEqual({ ok: false, error: 'like rejected' });
  // New: the failure is now surfaced to the user (exactly once).
  expect(alertSpy).toHaveBeenCalledTimes(1);
  expect(alertSpy).toHaveBeenCalledWith("Couldn't save your like", 'Please try again.', expect.any(Array), expect.any(Object));
});

test('toggleBookmark uses the bookmarks table (post-only, never feed_item_bookmarks)', async () => {
  mockRpc.mockResolvedValue({ data: [fakeVideoRow('v1', 1)], error: null });
  const { table } = mockTable();
  mockFrom.mockReturnValue(table);

  const { result } = await renderHook(() => useVideoFeed());
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  await act(async () => {
    await result.current.toggleBookmark('v1');
  });

  expect(result.current.items[0].bookmarked).toBe(true);
  expect(result.current.items[0].bookmark_count).toBe(3);
  expect(mockFrom).toHaveBeenCalledWith('bookmarks');
  expect(mockFrom).not.toHaveBeenCalledWith('feed_item_bookmarks');
});

test('toggleBookmark rolls back on failure', async () => {
  mockRpc.mockResolvedValue({ data: [fakeVideoRow('v1', 1)], error: null });
  const { table } = mockTable();
  table.insert.mockResolvedValueOnce({ data: null, error: { message: 'bookmark rejected' } });
  mockFrom.mockReturnValue(table);

  const { result } = await renderHook(() => useVideoFeed());
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  await act(async () => {
    await result.current.toggleBookmark('v1');
  });

  expect(result.current.items[0].bookmarked).toBe(false);
  expect(result.current.items[0].bookmark_count).toBe(2);
});

test('toggleLike on an unknown post id returns an error without throwing', async () => {
  mockRpc.mockResolvedValue({ data: [fakeVideoRow('v1', 1)], error: null });
  const { result } = await renderHook(() => useVideoFeed());
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  const outcome = await act(async () => result.current.toggleLike('does-not-exist'));
  expect(outcome).toEqual({ ok: false, error: 'Post not found.' });
});
