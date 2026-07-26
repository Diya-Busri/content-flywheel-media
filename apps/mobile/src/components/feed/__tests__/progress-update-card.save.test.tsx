/// <reference types="jest" />
import type { FeedProgressUpdate } from '@feedforward/shared';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

// T3 — Save is now self-contained via useLikeBookmark (local optimistic
// state), so it works off-Home (profile/search) where progress updates
// aren't in useFeed()'s Home-scoped items list and Save silently no-opped.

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
jest.mock('../feed-media', () => ({ CarouselMedia: () => null, SingleImageMedia: () => null, VideoMedia: () => null }));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import { ProgressUpdateCard } from '../progress-update-card';

const BASE_UPDATE: FeedProgressUpdate = {
  id: 'pu-1',
  author_id: 'author-1',
  author: { id: 'author-1', username: 'author', display_name: 'Author', avatar_path: null, is_private: false },
  goal_label: null,
  stage_from: null,
  stage_to: null,
  body: 'made progress',
  purpose: null,
  bookmarked: false,
  comment_count: 0,
  media: [],
  created_at: '2026-01-01T00:00:00Z',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockIsOnline = true;
  mockBookmarkFeedItem.mockResolvedValue({ ok: true });
  mockUnbookmarkFeedItem.mockResolvedValue({ ok: true });
});

test('pressing Save calls bookmarkFeedItem directly (not a useFeed no-op)', async () => {
  const view = await render(<ProgressUpdateCard progressUpdate={BASE_UPDATE} isActive={false} />);
  await fireEvent.press(view.getByLabelText('Save'));
  await waitFor(() => expect(mockBookmarkFeedItem).toHaveBeenCalledWith('pu-1'));
});

test('pressing Save on an already-saved update calls unbookmarkFeedItem', async () => {
  const view = await render(<ProgressUpdateCard progressUpdate={{ ...BASE_UPDATE, bookmarked: true }} isActive={false} />);
  await fireEvent.press(view.getByLabelText('Saved'));
  await waitFor(() => expect(mockUnbookmarkFeedItem).toHaveBeenCalledWith('pu-1'));
});

test('a failed save rolls back the optimistic state to Save', async () => {
  mockBookmarkFeedItem.mockResolvedValue({ ok: false, error: 'Could not update save' });
  const view = await render(<ProgressUpdateCard progressUpdate={BASE_UPDATE} isActive={false} />);
  await fireEvent.press(view.getByLabelText('Save'));
  await waitFor(() => expect(mockBookmarkFeedItem).toHaveBeenCalled());
  expect(view.getByLabelText('Save')).toBeTruthy();
});

test('pressing Save while offline never calls the network', async () => {
  mockIsOnline = false;
  const view = await render(<ProgressUpdateCard progressUpdate={BASE_UPDATE} isActive={false} />);
  fireEvent.press(view.getByLabelText('Save'));
  expect(mockBookmarkFeedItem).not.toHaveBeenCalled();
});
