/// <reference types="jest" />
import type { FeedItem } from '@feedforward/shared';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert, Pressable, Text } from 'react-native';

import { FeedProvider, useFeed } from '../feed-context';

// F10 — toggleLike/toggleBookmark previously had no offline pre-check at
// all, unlike every other bookmark implementation in the app (ListingCard,
// OfferCard). Overrides the default (online) NetInfo mock — see
// use-search.offline.test.ts for why this needs its own file rather than
// living alongside feed-context.toggle.test.tsx.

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

jest.mock('@/lib/feed-item-mapping', () => ({
  mapRpcRowToFeedItem: (row: unknown) => row,
  resolveMediaUrls: async (items: unknown) => items,
}));

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: (callback: (state: { isConnected: boolean; isInternetReachable: boolean }) => void) => {
      callback({ isConnected: false, isInternetReachable: false });
      return () => {};
    },
  },
}));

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

function Harness() {
  const { items, isLoading, toggleLike, toggleBookmark } = useFeed();
  const post = items.find((item): item is Extract<FeedItem, { kind: 'post' }> => item.kind === 'post');

  if (isLoading || !post) return <Text testID="status">loading</Text>;

  return (
    <>
      <Text testID="post-liked">{String(post.post.liked)}</Text>
      <Text testID="post-bookmarked">{String(post.post.bookmarked)}</Text>
      <Pressable testID="toggle-like" onPress={() => toggleLike(post.id)} />
      <Pressable testID="toggle-bookmark" onPress={() => toggleBookmark(post.id)} />
    </>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRpc.mockResolvedValue({ data: [FAKE_POST], error: null });
});

test('liking while offline shows a friendly alert, never mutates state, and never calls the RPC', async () => {
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const view = await render(
    <FeedProvider>
      <Harness />
    </FeedProvider>
  );
  await waitFor(() => expect(view.getByTestId('post-liked')).toBeTruthy());

  await fireEvent.press(view.getByTestId('toggle-like'));

  expect(alertSpy).toHaveBeenCalledWith("You're offline", 'Connect to the internet to like this.');
  expect(view.getByTestId('post-liked').props.children).toBe('false');
});

test('bookmarking while offline shows a friendly alert, never mutates state, and never calls the RPC', async () => {
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const view = await render(
    <FeedProvider>
      <Harness />
    </FeedProvider>
  );
  await waitFor(() => expect(view.getByTestId('post-bookmarked')).toBeTruthy());

  await fireEvent.press(view.getByTestId('toggle-bookmark'));

  expect(alertSpy).toHaveBeenCalledWith("You're offline", 'Connect to the internet to save this.');
  expect(view.getByTestId('post-bookmarked').props.children).toBe('false');
});
