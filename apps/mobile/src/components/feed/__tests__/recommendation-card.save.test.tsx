/// <reference types="jest" />
import type { FeedRecommendation } from '@feedforward/shared';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

// T3 — Save is now self-contained via useLikeBookmark (local optimistic
// state). Recommendations are never in Home's items list (HOME_FEED_KINDS
// = post/progress_update), so routing Save through useFeed().toggleBookmark
// made it silently no-op on every surface a recommendation appears on
// (Discover Browse, profile, search). No prior test existed for this card.

const mockBookmarkFeedItem = jest.fn();
const mockUnbookmarkFeedItem = jest.fn();
let mockIsOnline = true;

jest.mock('@/hooks/use-theme', () => ({ useTheme: () => new Proxy({}, { get: () => '#000000' }) }));
jest.mock('@/hooks/use-network-status', () => ({ useNetworkStatus: () => ({ isOnline: mockIsOnline }) }));
jest.mock('@/lib/use-like-bookmark', () => ({
  useLikeBookmark: () => ({ bookmarkFeedItem: mockBookmarkFeedItem, unbookmarkFeedItem: mockUnbookmarkFeedItem }),
}));
jest.mock('@/lib/auth-context', () => ({ useAuth: () => ({ session: null }) }));
jest.mock('@/lib/use-blocks', () => ({ useBlockUser: () => ({ blockUser: jest.fn() }) }));
jest.mock('../feed-media', () => ({ SingleImageMedia: () => null }));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import { RecommendationCard } from '../recommendation-card';

const BASE: FeedRecommendation = {
  id: 'rec-1',
  author_id: 'author-1',
  author: { id: 'author-1', username: 'author', display_name: 'Author', avatar_path: null, is_private: false },
  title: 'Atomic Habits',
  reason: 'Reframed how I think about small daily progress.',
  link_url: null,
  goal_category: null,
  image: null,
  bookmarked: false,
  comment_count: 2,
  created_at: '2026-01-01T00:00:00Z',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockIsOnline = true;
  mockBookmarkFeedItem.mockResolvedValue({ ok: true });
  mockUnbookmarkFeedItem.mockResolvedValue({ ok: true });
});

test('pressing Save calls bookmarkFeedItem directly (not a useFeed no-op)', async () => {
  const view = await render(<RecommendationCard recommendation={BASE} isActive={false} />);
  await fireEvent.press(view.getByLabelText('Save'));
  await waitFor(() => expect(mockBookmarkFeedItem).toHaveBeenCalledWith('rec-1'));
});

test('pressing Save on an already-saved recommendation calls unbookmarkFeedItem', async () => {
  const view = await render(<RecommendationCard recommendation={{ ...BASE, bookmarked: true }} isActive={false} />);
  await fireEvent.press(view.getByLabelText('Saved'));
  await waitFor(() => expect(mockUnbookmarkFeedItem).toHaveBeenCalledWith('rec-1'));
});

test('a failed save rolls back the optimistic state to Save', async () => {
  mockBookmarkFeedItem.mockResolvedValue({ ok: false, error: 'Could not update save' });
  const view = await render(<RecommendationCard recommendation={BASE} isActive={false} />);
  await fireEvent.press(view.getByLabelText('Save'));
  await waitFor(() => expect(mockBookmarkFeedItem).toHaveBeenCalled());
  expect(view.getByLabelText('Save')).toBeTruthy();
});

test('pressing Save while offline never calls the network', async () => {
  mockIsOnline = false;
  const view = await render(<RecommendationCard recommendation={BASE} isActive={false} />);
  fireEvent.press(view.getByLabelText('Save'));
  expect(mockBookmarkFeedItem).not.toHaveBeenCalled();
});
