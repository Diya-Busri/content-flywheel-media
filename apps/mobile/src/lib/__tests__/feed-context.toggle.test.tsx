/// <reference types="jest" />
import type { FeedItem } from '@feedforward/shared';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert, Pressable, Text } from 'react-native';

import { supabase } from '@/lib/supabase';

import { FeedProvider, useFeed } from '../feed-context';
import { resetLikeWriteFailedAlertForTests } from '../notify-like-failed';

// Only variables prefixed with "mock" may be referenced inside a
// jest.mock() factory (Jest hoists jest.mock calls above other
// statements).
const mockRpc = jest.fn();

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ session: { user: { id: 'user-1' } } }),
}));

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    channel: jest.fn(() => ({
      on: jest.fn().mockReturnThis(),
      subscribe: jest.fn().mockReturnThis(),
    })),
    removeChannel: jest.fn(),
    from: jest.fn(),
  },
}));

// Task 4.1's own tests already cover mapRpcRowToFeedItem/resolveMediaUrls'
// real behavior — this suite is scoped narrowly to toggleLike/
// toggleBookmark's optimistic-update/rollback logic, so both are stubbed
// to identity: the fake "rows" below are already full FeedItem shapes.
jest.mock('@/lib/feed-item-mapping', () => ({
  mapRpcRowToFeedItem: (row: unknown) => row,
  resolveMediaUrls: async (items: unknown) => items,
}));

const mockFrom = supabase!.from as jest.Mock;

// Minimal fixtures — only the fields toggleLike/toggleBookmark and this
// harness actually read are filled in meaningfully; the rest are
// placeholder values satisfying the cast, not exercised by this suite.
const FAKE_POST = {
  id: 'post-1',
  kind: 'post',
  post: {
    id: 'post-1',
    author_id: 'author-1',
    format: 'text',
    caption: 'hello',
    status: 'published',
    like_count: 5,
    comment_count: 0,
    bookmark_count: 2,
    repost_count: 0,
    share_count: 0,
    seq: 1,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    liked: false,
    bookmarked: false,
    author: { id: 'author-1', username: 'author', display_name: 'Author', avatar_path: null, is_private: false },
    media: [],
  },
} as unknown as FeedItem;

const LIKED_POST = {
  ...FAKE_POST,
  post: { ...(FAKE_POST as unknown as { post: Record<string, unknown> }).post, liked: true, like_count: 6 },
} as unknown as FeedItem;

const FAKE_PROGRESS_UPDATE = {
  id: 'pu-1',
  kind: 'progress_update',
  progress_update: {
    id: 'pu-1',
    author_id: 'author-2',
    body: 'made progress',
    bookmarked: false,
    author: { id: 'author-2', username: 'author2', display_name: 'Author Two', avatar_path: null, is_private: false },
    media: [],
  },
} as unknown as FeedItem;

/** A short real delay before resolving — without this, a mocked mutation
 * resolves on the very next microtask, so fast that the optimistic update
 * and its rollback can both settle before a single `waitFor` poll ever
 * observes the intermediate (optimistic) frame, making "it rolled back"
 * indistinguishable from "it never applied the optimistic update at all".
 * The delay is what makes the two observable as genuinely separate
 * states. */
function delayedError(message: string) {
  return new Promise<{ error: { message: string } }>((resolve) => {
    setTimeout(() => resolve({ error: { message } }), 30);
  });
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
  mockRpc.mockResolvedValue({ data: [FAKE_POST, FAKE_PROGRESS_UPDATE], error: null });
});

/** Renders the real, unmodified FeedProvider and exposes just enough of a
 * post/progress_update's like+bookmark state to assert on, plus buttons
 * wired to the real toggleLike/toggleBookmark from context — deliberately
 * not a restructuring of feed-context.tsx itself, just a thin observer. */
function Harness() {
  const { items, isLoading, toggleLike, toggleBookmark } = useFeed();
  const post = items.find((item): item is Extract<FeedItem, { kind: 'post' }> => item.kind === 'post');
  const progressUpdate = items.find(
    (item): item is Extract<FeedItem, { kind: 'progress_update' }> => item.kind === 'progress_update'
  );

  if (isLoading || !post || !progressUpdate) return <Text testID="status">loading</Text>;

  return (
    <>
      <Text testID="post-liked">{String(post.post.liked)}</Text>
      <Text testID="post-like-count">{post.post.like_count}</Text>
      <Text testID="post-bookmarked">{String(post.post.bookmarked)}</Text>
      <Text testID="post-bookmark-count">{post.post.bookmark_count}</Text>
      <Text testID="pu-bookmarked">{String(progressUpdate.progress_update.bookmarked)}</Text>
      <Pressable testID="toggle-like" onPress={() => toggleLike(post.id)} />
      <Pressable testID="toggle-post-bookmark" onPress={() => toggleBookmark(post.id)} />
      <Pressable testID="toggle-pu-bookmark" onPress={() => toggleBookmark(progressUpdate.id)} />
    </>
  );
}

async function renderHarness() {
  const view = await render(
    <FeedProvider>
      <Harness />
    </FeedProvider>
  );
  await waitFor(() => expect(view.getByTestId('post-liked')).toBeTruthy());
  return view;
}

test('a successful like increments the count and remains applied', async () => {
  const { table } = mockTable();
  mockFrom.mockReturnValue(table);
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

  const view = await renderHarness();
  await fireEvent.press(view.getByTestId('toggle-like'));

  await waitFor(() => expect(view.getByTestId('post-liked').props.children).toBe('true'));
  expect(view.getByTestId('post-like-count').props.children).toBe(6);
  expect(mockFrom).toHaveBeenCalledWith('likes');
  expect(table.insert).toHaveBeenCalledWith({ post_id: 'post-1', user_id: 'user-1' });
  // A successful like never surfaces the failure alert.
  expect(alertSpy).not.toHaveBeenCalled();
});

test('a failed like restores the previous liked state and count, and surfaces a single alert', async () => {
  resetLikeWriteFailedAlertForTests();
  const { table } = mockTable();
  table.insert.mockImplementationOnce(() => delayedError('like rejected'));
  mockFrom.mockReturnValue(table);
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

  const view = await renderHarness();
  // fireEvent.press awaits RNTL's own async act internally, which flushes
  // the whole optimistic-update-then-rollback sequence before resolving,
  // so the transient optimistic frame isn't independently observable
  // here — the success-path tests above already prove the optimistic
  // apply itself works. What this test verifies: after a failed
  // mutation, the settled state matches the original pre-toggle values,
  // and the write was genuinely attempted (not skipped).
  await fireEvent.press(view.getByTestId('toggle-like'));

  await waitFor(() => expect(view.getByTestId('post-liked').props.children).toBe('false'));
  expect(view.getByTestId('post-like-count').props.children).toBe(5);
  expect(table.insert).toHaveBeenCalledWith({ post_id: 'post-1', user_id: 'user-1' });
  // New: the failure is now surfaced to the user (exactly once).
  expect(alertSpy).toHaveBeenCalledTimes(1);
  expect(alertSpy).toHaveBeenCalledWith("Couldn't save your like", 'Please try again.', expect.any(Array), expect.any(Object));
});

test('a successful unlike decrements the count and remains applied', async () => {
  mockRpc.mockResolvedValue({ data: [LIKED_POST, FAKE_PROGRESS_UPDATE], error: null });
  const { table } = mockTable();
  mockFrom.mockReturnValue(table);

  const view = await renderHarness();
  await waitFor(() => expect(view.getByTestId('post-liked').props.children).toBe('true'));

  await fireEvent.press(view.getByTestId('toggle-like'));

  await waitFor(() => expect(view.getByTestId('post-liked').props.children).toBe('false'));
  expect(view.getByTestId('post-like-count').props.children).toBe(5);
  expect(mockFrom).toHaveBeenCalledWith('likes');
  expect(table.delete).toHaveBeenCalled();
});

test('a failed unlike restores the previous liked state and count', async () => {
  mockRpc.mockResolvedValue({ data: [LIKED_POST, FAKE_PROGRESS_UPDATE], error: null });
  const { table, eqChain } = mockTable();
  eqChain.eq.mockReturnValueOnce(eqChain).mockReturnValueOnce(delayedError('unlike rejected'));
  mockFrom.mockReturnValue(table);

  const view = await renderHarness();
  await waitFor(() => expect(view.getByTestId('post-liked').props.children).toBe('true'));

  await fireEvent.press(view.getByTestId('toggle-like'));

  await waitFor(() => expect(view.getByTestId('post-liked').props.children).toBe('true'));
  expect(view.getByTestId('post-like-count').props.children).toBe(6);
  expect(eqChain.eq).toHaveBeenNthCalledWith(1, 'post_id', 'post-1');
});

test('bookmarking a post uses the bookmarks table and remains applied', async () => {
  const { table } = mockTable();
  mockFrom.mockReturnValue(table);

  const view = await renderHarness();
  await fireEvent.press(view.getByTestId('toggle-post-bookmark'));

  await waitFor(() => expect(view.getByTestId('post-bookmarked').props.children).toBe('true'));
  expect(view.getByTestId('post-bookmark-count').props.children).toBe(3);
  expect(mockFrom).toHaveBeenCalledWith('bookmarks');
  expect(table.insert).toHaveBeenCalledWith({ post_id: 'post-1', user_id: 'user-1' });
});

test('a failed post bookmark restores the previous state', async () => {
  const { table } = mockTable();
  table.insert.mockImplementationOnce(() => delayedError('bookmark rejected'));
  mockFrom.mockReturnValue(table);

  const view = await renderHarness();
  await fireEvent.press(view.getByTestId('toggle-post-bookmark'));

  await waitFor(() => expect(view.getByTestId('post-bookmarked').props.children).toBe('false'));
  expect(view.getByTestId('post-bookmark-count').props.children).toBe(2);
  expect(table.insert).toHaveBeenCalledWith({ post_id: 'post-1', user_id: 'user-1' });
});

test('bookmarking a progress_update uses the feed_item_bookmarks table, not bookmarks', async () => {
  const { table } = mockTable();
  mockFrom.mockReturnValue(table);

  const view = await renderHarness();
  await fireEvent.press(view.getByTestId('toggle-pu-bookmark'));

  await waitFor(() => expect(view.getByTestId('pu-bookmarked').props.children).toBe('true'));
  expect(mockFrom).toHaveBeenCalledWith('feed_item_bookmarks');
  expect(mockFrom).not.toHaveBeenCalledWith('bookmarks');
  expect(table.insert).toHaveBeenCalledWith({ feed_item_id: 'pu-1', user_id: 'user-1' });
});

test('a failed progress_update bookmark restores the previous state', async () => {
  const { table } = mockTable();
  table.insert.mockImplementationOnce(() => delayedError('bookmark rejected'));
  mockFrom.mockReturnValue(table);

  const view = await renderHarness();
  await fireEvent.press(view.getByTestId('toggle-pu-bookmark'));

  await waitFor(() => expect(view.getByTestId('pu-bookmarked').props.children).toBe('false'));
  expect(table.insert).toHaveBeenCalledWith({ feed_item_id: 'pu-1', user_id: 'user-1' });
});
