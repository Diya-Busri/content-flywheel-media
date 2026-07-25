/// <reference types="jest" />
import { renderHook } from '@testing-library/react-native';

import { supabase } from '@/lib/supabase';

import { useLikeBookmark } from '../use-like-bookmark';

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ session: { user: { id: 'user-1' } } }),
}));

jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: jest.fn(),
  },
}));

const mockFrom = supabase!.from as jest.Mock;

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

test('like inserts into the likes table', async () => {
  const { table } = mockTable();
  mockFrom.mockReturnValue(table);

  const { result } = await renderHook(() => useLikeBookmark());
  const outcome = await result.current.like('post-1');

  expect(mockFrom).toHaveBeenCalledWith('likes');
  expect(table.insert).toHaveBeenCalledWith({ post_id: 'post-1', user_id: 'user-1' });
  expect(outcome).toEqual({ ok: true });
});

test('unlike deletes from the likes table filtered by post and user', async () => {
  const { table, eqChain } = mockTable();
  eqChain.eq.mockReturnValueOnce(eqChain).mockReturnValueOnce(Promise.resolve({ error: null }));
  mockFrom.mockReturnValue(table);

  const { result } = await renderHook(() => useLikeBookmark());
  const outcome = await result.current.unlike('post-1');

  expect(mockFrom).toHaveBeenCalledWith('likes');
  expect(table.delete).toHaveBeenCalled();
  expect(eqChain.eq).toHaveBeenNthCalledWith(1, 'post_id', 'post-1');
  expect(eqChain.eq).toHaveBeenNthCalledWith(2, 'user_id', 'user-1');
  expect(outcome).toEqual({ ok: true });
});

test('bookmarkPost inserts into the bookmarks table', async () => {
  const { table } = mockTable();
  mockFrom.mockReturnValue(table);

  const { result } = await renderHook(() => useLikeBookmark());
  const outcome = await result.current.bookmarkPost('post-1');

  expect(mockFrom).toHaveBeenCalledWith('bookmarks');
  expect(table.insert).toHaveBeenCalledWith({ post_id: 'post-1', user_id: 'user-1' });
  expect(outcome).toEqual({ ok: true });
});

test('unbookmarkPost deletes from the bookmarks table filtered by post and user', async () => {
  const { table, eqChain } = mockTable();
  eqChain.eq.mockReturnValueOnce(eqChain).mockReturnValueOnce(Promise.resolve({ error: null }));
  mockFrom.mockReturnValue(table);

  const { result } = await renderHook(() => useLikeBookmark());
  const outcome = await result.current.unbookmarkPost('post-1');

  expect(mockFrom).toHaveBeenCalledWith('bookmarks');
  expect(eqChain.eq).toHaveBeenNthCalledWith(1, 'post_id', 'post-1');
  expect(eqChain.eq).toHaveBeenNthCalledWith(2, 'user_id', 'user-1');
  expect(outcome).toEqual({ ok: true });
});

test('bookmarkFeedItem inserts into the feed_item_bookmarks table', async () => {
  const { table } = mockTable();
  mockFrom.mockReturnValue(table);

  const { result } = await renderHook(() => useLikeBookmark());
  const outcome = await result.current.bookmarkFeedItem('item-1');

  expect(mockFrom).toHaveBeenCalledWith('feed_item_bookmarks');
  expect(table.insert).toHaveBeenCalledWith({ feed_item_id: 'item-1', user_id: 'user-1' });
  expect(outcome).toEqual({ ok: true });
});

test('unbookmarkFeedItem deletes from the feed_item_bookmarks table filtered by feed item and user', async () => {
  const { table, eqChain } = mockTable();
  eqChain.eq.mockReturnValueOnce(eqChain).mockReturnValueOnce(Promise.resolve({ error: null }));
  mockFrom.mockReturnValue(table);

  const { result } = await renderHook(() => useLikeBookmark());
  const outcome = await result.current.unbookmarkFeedItem('item-1');

  expect(mockFrom).toHaveBeenCalledWith('feed_item_bookmarks');
  expect(eqChain.eq).toHaveBeenNthCalledWith(1, 'feed_item_id', 'item-1');
  expect(eqChain.eq).toHaveBeenNthCalledWith(2, 'user_id', 'user-1');
  expect(outcome).toEqual({ ok: true });
});

test('a failed mutation returns a friendly error rather than throwing', async () => {
  const { table } = mockTable();
  table.insert.mockResolvedValueOnce({ data: null, error: { message: 'insert rejected' } });
  mockFrom.mockReturnValue(table);

  const { result } = await renderHook(() => useLikeBookmark());
  const outcome = await result.current.like('post-1');

  expect(outcome).toEqual({ ok: false, error: 'insert rejected' });
});

test('each function is stateless — it never reads or writes any items-list state', async () => {
  // Structural check, not a runtime one: useLikeBookmark's return value has
  // exactly the six mutation functions and nothing else (no items, no
  // setItems, no loading/error state) — enforced by the module's own
  // return type, verified here by shape.
  const { result } = await renderHook(() => useLikeBookmark());
  expect(Object.keys(result.current).sort()).toEqual(
    ['bookmarkFeedItem', 'bookmarkPost', 'like', 'unbookmarkFeedItem', 'unbookmarkPost', 'unlike'].sort()
  );
});
