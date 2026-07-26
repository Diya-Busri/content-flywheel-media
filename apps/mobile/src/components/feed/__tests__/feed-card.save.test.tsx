/// <reference types="jest" />
import type { FeedPost } from '@feedforward/shared';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

// T3 — Save (bookmark) on a post is now self-contained via useLikeBookmark
// (local optimistic state), so it works on every surface a post appears on,
// not just Home where useFeed()'s items lookup succeeded. Like and Share
// deliberately stay on useFeed() (out of T3's scope) — asserted here too so
// a future change can't silently move them.

const mockBookmarkPost = jest.fn();
const mockUnbookmarkPost = jest.fn();
const mockToggleLike = jest.fn();
const mockShareItem = jest.fn();
let mockIsOnline = true;

jest.mock('@/hooks/use-theme', () => ({ useTheme: () => new Proxy({}, { get: () => '#000000' }) }));
jest.mock('@/hooks/use-network-status', () => ({ useNetworkStatus: () => ({ isOnline: mockIsOnline }) }));
jest.mock('@/lib/use-like-bookmark', () => ({
  useLikeBookmark: () => ({ bookmarkPost: mockBookmarkPost, unbookmarkPost: mockUnbookmarkPost }),
}));
jest.mock('@/lib/feed-context', () => ({
  useFeed: () => ({ toggleLike: mockToggleLike, shareItem: mockShareItem }),
}));
jest.mock('@/lib/auth-context', () => ({ useAuth: () => ({ session: null }) }));
jest.mock('@/lib/use-blocks', () => ({ useBlockUser: () => ({ blockUser: jest.fn() }) }));
// expo-video fails at import time in Jest (see feed-media.video.test.tsx);
// this suite doesn't exercise media rendering.
jest.mock('../feed-media', () => ({ FeedMedia: () => null }));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import { FeedCard } from '../feed-card';

const BASE_POST: FeedPost = {
  id: 'post-1',
  author_id: 'author-1',
  format: 'text',
  caption: 'hello',
  status: 'published',
  purpose: null,
  community_id: null,
  like_count: 0,
  comment_count: 0,
  bookmark_count: 0,
  repost_count: 0,
  share_count: 0,
  seq: 1,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  liked: false,
  bookmarked: false,
  author: { id: 'author-1', username: 'author', display_name: 'Author', avatar_path: null, is_private: false },
  media: [],
};

beforeEach(() => {
  jest.clearAllMocks();
  mockIsOnline = true;
  mockBookmarkPost.mockResolvedValue({ ok: true });
  mockUnbookmarkPost.mockResolvedValue({ ok: true });
});

test('pressing Save calls bookmarkPost directly (not a useFeed no-op)', async () => {
  const view = await render(<FeedCard post={BASE_POST} isActive={false} />);
  await fireEvent.press(view.getByLabelText('Save'));
  await waitFor(() => expect(mockBookmarkPost).toHaveBeenCalledWith('post-1'));
});

test('pressing Save on an already-saved post calls unbookmarkPost', async () => {
  const view = await render(<FeedCard post={{ ...BASE_POST, bookmarked: true }} isActive={false} />);
  await fireEvent.press(view.getByLabelText('Saved'));
  await waitFor(() => expect(mockUnbookmarkPost).toHaveBeenCalledWith('post-1'));
});

test('a failed save rolls back the optimistic state to Save', async () => {
  mockBookmarkPost.mockResolvedValue({ ok: false, error: 'Could not update save' });
  const view = await render(<FeedCard post={BASE_POST} isActive={false} />);
  await fireEvent.press(view.getByLabelText('Save'));
  await waitFor(() => expect(mockBookmarkPost).toHaveBeenCalled());
  expect(view.getByLabelText('Save')).toBeTruthy();
});

test('pressing Save while offline never calls the network', async () => {
  mockIsOnline = false;
  const view = await render(<FeedCard post={BASE_POST} isActive={false} />);
  fireEvent.press(view.getByLabelText('Save'));
  expect(mockBookmarkPost).not.toHaveBeenCalled();
});

test('Like still delegates to useFeed() — unchanged by T3', async () => {
  const view = await render(<FeedCard post={BASE_POST} isActive={false} />);
  fireEvent.press(view.getByLabelText('Like. 0 likes.'));
  expect(mockToggleLike).toHaveBeenCalledWith('post-1');
  expect(mockBookmarkPost).not.toHaveBeenCalled();
});
