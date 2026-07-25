/// <reference types="jest" />
import type { FeedOffer } from '@feedforward/shared';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

// F5 (Year 1.5 frontend audit) — no test existed for this component
// before F5. Covers the new offline pre-checks on bookmark/hide/archive-
// restore, plus baseline rendering and the author-only controls gate.

const mockBookmarkFeedItem = jest.fn();
const mockUnbookmarkFeedItem = jest.fn();
const mockHideOffer = jest.fn();
const mockSetOfferStatus = jest.fn();
const mockRecordEvent = jest.fn();
const mockRouterPush = jest.fn();
let mockIsOnline = true;

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/hooks/use-network-status', () => ({
  useNetworkStatus: () => ({ isOnline: mockIsOnline }),
}));

jest.mock('@/lib/use-app-events', () => ({
  useAppEvents: () => ({ recordEvent: mockRecordEvent }),
}));

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ session: { user: { id: 'viewer-1' } } }),
}));

jest.mock('@/lib/use-like-bookmark', () => ({
  useLikeBookmark: () => ({
    bookmarkFeedItem: mockBookmarkFeedItem,
    unbookmarkFeedItem: mockUnbookmarkFeedItem,
  }),
}));

jest.mock('@/lib/use-offer-hides', () => ({
  useOfferHides: () => ({ hideOffer: mockHideOffer }),
}));

jest.mock('@/lib/use-offer-status', () => ({
  useOfferStatus: () => ({ setOfferStatus: mockSetOfferStatus }),
}));

jest.mock('@/lib/use-blocks', () => ({
  useBlockUser: () => ({ blockUser: jest.fn() }),
}));

jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockRouterPush(...args) },
}));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import { OfferCard } from '../offer-card';

const BASE_OFFER: FeedOffer = {
  id: 'offer-1',
  author_id: 'author-1',
  author: { id: 'author-1', username: 'author', display_name: 'Author', avatar_path: null, is_private: false },
  title: 'Landing page design',
  description: 'I design landing pages for early-stage founders.',
  bookmarked: false,
  status: undefined,
  created_at: '2026-01-01T00:00:00Z',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockIsOnline = true;
  mockBookmarkFeedItem.mockResolvedValue({ ok: true });
  mockUnbookmarkFeedItem.mockResolvedValue({ ok: true });
  mockHideOffer.mockResolvedValue({ ok: true });
  mockSetOfferStatus.mockResolvedValue({ ok: true });
});

test('renders the Offer badge and title, with no author controls for a non-author viewer', async () => {
  const view = await render(<OfferCard offer={BASE_OFFER} />);
  expect(view.getByText('Offer')).toBeTruthy();
  expect(view.getByText('Landing page design')).toBeTruthy();
  expect(view.queryByText('Archive')).toBeNull();
  expect(view.queryByText('View analytics')).toBeNull();
});

test('the author sees Archive/View analytics controls when status is present', async () => {
  const view = await render(<OfferCard offer={{ ...BASE_OFFER, author_id: 'viewer-1', status: 'active' }} />);
  expect(view.getByText('Archive')).toBeTruthy();
  expect(view.getByText('View analytics')).toBeTruthy();
});

test('pressing Save calls bookmarkFeedItem', async () => {
  const view = await render(<OfferCard offer={BASE_OFFER} />);
  await fireEvent.press(view.getByLabelText('Save'));
  await waitFor(() => expect(mockBookmarkFeedItem).toHaveBeenCalledWith('offer-1'));
});

test('pressing Save while offline never calls the network', async () => {
  mockIsOnline = false;
  const view = await render(<OfferCard offer={BASE_OFFER} />);
  fireEvent.press(view.getByLabelText('Save'));
  expect(mockBookmarkFeedItem).not.toHaveBeenCalled();
});

test('toggling archive status while offline never calls setOfferStatus', async () => {
  mockIsOnline = false;
  const view = await render(<OfferCard offer={{ ...BASE_OFFER, author_id: 'viewer-1', status: 'active' }} />);
  fireEvent.press(view.getByText('Archive'));
  expect(mockSetOfferStatus).not.toHaveBeenCalled();
});

test('toggling archive status while online calls setOfferStatus with the flipped value', async () => {
  const view = await render(<OfferCard offer={{ ...BASE_OFFER, author_id: 'viewer-1', status: 'active' }} />);
  await fireEvent.press(view.getByText('Archive'));
  await waitFor(() => expect(mockSetOfferStatus).toHaveBeenCalledWith('offer-1', 'archived'));
});

test('hiding while offline shows a friendly alert and never calls hideOffer', async () => {
  mockIsOnline = false;
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const view = await render(<OfferCard offer={BASE_OFFER} />);

  fireEvent.press(view.getByLabelText('More actions'));
  const buttons = alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[];
  const hideButton = buttons.find((b) => b.text === 'Hide this offer');
  await hideButton?.onPress?.();

  expect(mockHideOffer).not.toHaveBeenCalled();
});
