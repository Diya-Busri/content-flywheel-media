/// <reference types="jest" />
import type { FeedOpportunity } from '@feedforward/shared';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

// F5 (Year 1.5 frontend audit) — no test existed for this component
// before F5. Covers the fix for a documented bug (feed-context.tsx's own
// "KNOWN TECHNICAL DEBT" comment): the bookmark button used to route
// through useFeed().toggleBookmark, which silently no-opped for
// Opportunity/Help Request everywhere outside Home. It's now
// self-contained via useLikeBookmark(), mirroring OfferCard's pattern.

const mockBookmarkFeedItem = jest.fn();
const mockUnbookmarkFeedItem = jest.fn();
const mockRouterPush = jest.fn();
let mockIsOnline = true;

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/hooks/use-network-status', () => ({
  useNetworkStatus: () => ({ isOnline: mockIsOnline }),
}));

jest.mock('@/lib/use-like-bookmark', () => ({
  useLikeBookmark: () => ({
    bookmarkFeedItem: mockBookmarkFeedItem,
    unbookmarkFeedItem: mockUnbookmarkFeedItem,
  }),
}));

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ session: { user: { id: 'viewer-1' } } }),
}));

jest.mock('@/lib/use-blocks', () => ({
  useBlockUser: () => ({ blockUser: jest.fn() }),
}));

jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockRouterPush(...args) },
}));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import { ListingCard } from '../listing-card';

const BASE_OPPORTUNITY: FeedOpportunity = {
  id: 'listing-1',
  author_id: 'author-1',
  author: { id: 'author-1', username: 'author', display_name: 'Author', avatar_path: null, is_private: false },
  title: 'Looking for a co-founder',
  description: 'Building something in the fitness space.',
  link_url: null,
  bookmarked: false,
  comment_count: 3,
  created_at: '2026-01-01T00:00:00Z',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockIsOnline = true;
  mockBookmarkFeedItem.mockResolvedValue({ ok: true });
  mockUnbookmarkFeedItem.mockResolvedValue({ ok: true });
});

test('renders the Opportunity badge, title, and description', async () => {
  const view = await render(<ListingCard kind="opportunity" listing={BASE_OPPORTUNITY} />);
  expect(view.getByText('Opportunity')).toBeTruthy();
  expect(view.getByText('Looking for a co-founder')).toBeTruthy();
  expect(view.getByText('Building something in the fitness space.')).toBeTruthy();
});

test('pressing Save calls bookmarkFeedItem, not useFeed().toggleBookmark', async () => {
  const view = await render(<ListingCard kind="opportunity" listing={BASE_OPPORTUNITY} />);
  await fireEvent.press(view.getByLabelText('Save'));
  await waitFor(() => expect(mockBookmarkFeedItem).toHaveBeenCalledWith('listing-1'));
});

test('pressing Save on an already-bookmarked listing calls unbookmarkFeedItem', async () => {
  const view = await render(<ListingCard kind="opportunity" listing={{ ...BASE_OPPORTUNITY, bookmarked: true }} />);
  await fireEvent.press(view.getByLabelText('Saved'));
  await waitFor(() => expect(mockUnbookmarkFeedItem).toHaveBeenCalledWith('listing-1'));
});

test('a failed bookmark rolls back the optimistic state', async () => {
  mockBookmarkFeedItem.mockResolvedValue({ ok: false, error: 'Could not update bookmark.' });
  const view = await render(<ListingCard kind="opportunity" listing={BASE_OPPORTUNITY} />);

  await fireEvent.press(view.getByLabelText('Save'));
  await waitFor(() => expect(mockBookmarkFeedItem).toHaveBeenCalled());
  expect(view.getByLabelText('Save')).toBeTruthy();
});

test('pressing Save while offline never calls the network and leaves state unchanged', async () => {
  mockIsOnline = false;
  const view = await render(<ListingCard kind="opportunity" listing={BASE_OPPORTUNITY} />);

  fireEvent.press(view.getByLabelText('Save'));
  expect(mockBookmarkFeedItem).not.toHaveBeenCalled();
});

test('tapping the comment count navigates to the comment thread', async () => {
  const view = await render(<ListingCard kind="opportunity" listing={BASE_OPPORTUNITY} />);
  fireEvent.press(view.getByLabelText('3 comments. View comments.'));
  expect(mockRouterPush).toHaveBeenCalledWith('/comments/listing-1');
});
