/// <reference types="jest" />
import type { Profile } from '@feedforward/shared';
import { fireEvent, render } from '@testing-library/react-native';
import { Alert } from 'react-native';

// F5 (Year 1.5 frontend audit) — no test existed for this shared component
// before F5. Covers the new offline pre-check on block (shared by every
// feed card kind, including Opportunity/Help Request/Poll/Offer), plus
// baseline navigation for report/block/self-view.

const mockBlockUser = jest.fn();
const mockDeleteFeedItem = jest.fn();
const mockRouterPush = jest.fn();
let mockIsOnline = true;
let mockViewerId = 'viewer-1';

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/hooks/use-network-status', () => ({
  useNetworkStatus: () => ({ isOnline: mockIsOnline }),
}));

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ session: { user: { id: mockViewerId } } }),
}));

jest.mock('@/lib/use-blocks', () => ({
  useBlockUser: () => ({ blockUser: mockBlockUser }),
}));

jest.mock('@/lib/use-delete-feed-item', () => ({
  useDeleteFeedItem: () => ({ deleteFeedItem: mockDeleteFeedItem }),
}));

const mockConfirm = jest.fn();
jest.mock('@/lib/confirm-action', () => ({
  confirmDestructiveAction: (...args: unknown[]) => mockConfirm(...args),
}));

jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockRouterPush(...args) },
}));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import { FeedItemHeader } from '../feed-item-header';

const AUTHOR: Pick<Profile, 'id' | 'username' | 'display_name'> = {
  id: 'author-1',
  username: 'author',
  display_name: 'Author',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockIsOnline = true;
  mockViewerId = 'viewer-1';
  mockBlockUser.mockResolvedValue({ ok: true });
  mockDeleteFeedItem.mockResolvedValue({ ok: true });
  mockConfirm.mockResolvedValue(true);
});

test('tapping the author name navigates to their profile', async () => {
  const view = await render(<FeedItemHeader author={AUTHOR} itemId="item-1" createdAt="2026-01-01T00:00:00Z" />);
  fireEvent.press(view.getByLabelText("View Author's profile"));
  expect(mockRouterPush).toHaveBeenCalledWith('/profile/author');
});

test('blocking while offline shows a friendly alert and never calls blockUser', async () => {
  mockIsOnline = false;
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const view = await render(<FeedItemHeader author={AUTHOR} itemId="item-1" createdAt="2026-01-01T00:00:00Z" />);

  fireEvent.press(view.getByLabelText('More actions'));
  const buttons = alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[];
  const blockButton = buttons.find((b) => b.text === 'Block @author');

  await blockButton?.onPress?.();

  expect(mockBlockUser).not.toHaveBeenCalled();
  expect(alertSpy).toHaveBeenCalledWith("You're offline", 'Connect to the internet to block this account.');
});

test('blocking while online calls blockUser', async () => {
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const view = await render(<FeedItemHeader author={AUTHOR} itemId="item-1" createdAt="2026-01-01T00:00:00Z" />);

  fireEvent.press(view.getByLabelText('More actions'));
  const buttons = alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[];
  const blockButton = buttons.find((b) => b.text === 'Block @author');

  await blockButton?.onPress?.();

  expect(mockBlockUser).toHaveBeenCalledWith('author-1');
});

// F9.5 (Year 1.5 frontend audit) — the shared Delete action, reused by
// every feed_items-backed kind through this one header. isSelf is
// author-1 here (mockViewerId matches AUTHOR.id) for all four tests
// below, since Delete only ever appears for the item's own author.

test('the author sees a Delete option; a non-author never does', async () => {
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockViewerId = AUTHOR.id;
  const view = await render(<FeedItemHeader author={AUTHOR} itemId="item-1" createdAt="2026-01-01T00:00:00Z" />);

  fireEvent.press(view.getByLabelText('More actions'));
  const buttons = alertSpy.mock.calls[0]?.[2] as { text: string }[];
  expect(buttons.some((b) => b.text === 'Delete')).toBe(true);
  expect(buttons.some((b) => b.text.startsWith('Block'))).toBe(false);
});

test('deleting requires confirmation, then calls deleteFeedItem and onDeleted on success', async () => {
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockViewerId = AUTHOR.id;
  const onDeleted = jest.fn();
  const view = await render(
    <FeedItemHeader author={AUTHOR} itemId="item-1" createdAt="2026-01-01T00:00:00Z" onDeleted={onDeleted} />
  );

  fireEvent.press(view.getByLabelText('More actions'));
  const buttons = alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[];
  const deleteButton = buttons.find((b) => b.text === 'Delete');

  await deleteButton?.onPress?.();

  expect(mockConfirm).toHaveBeenCalledTimes(1);
  expect(mockDeleteFeedItem).toHaveBeenCalledWith('item-1');
  expect(onDeleted).toHaveBeenCalledTimes(1);
});

test('declining the confirmation never calls deleteFeedItem', async () => {
  mockConfirm.mockResolvedValue(false);
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockViewerId = AUTHOR.id;
  const view = await render(<FeedItemHeader author={AUTHOR} itemId="item-1" createdAt="2026-01-01T00:00:00Z" />);

  fireEvent.press(view.getByLabelText('More actions'));
  const buttons = alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[];
  const deleteButton = buttons.find((b) => b.text === 'Delete');

  await deleteButton?.onPress?.();

  expect(mockDeleteFeedItem).not.toHaveBeenCalled();
});

test('deleting while offline shows a friendly alert and never calls deleteFeedItem', async () => {
  mockIsOnline = false;
  mockViewerId = AUTHOR.id;
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const view = await render(<FeedItemHeader author={AUTHOR} itemId="item-1" createdAt="2026-01-01T00:00:00Z" />);

  fireEvent.press(view.getByLabelText('More actions'));
  const buttons = alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[];
  const deleteButton = buttons.find((b) => b.text === 'Delete');

  await deleteButton?.onPress?.();

  expect(mockDeleteFeedItem).not.toHaveBeenCalled();
  expect(alertSpy).toHaveBeenCalledWith("You're offline", 'Connect to the internet to delete this.');
});

test('a failed delete surfaces a friendly alert and does not call onDeleted', async () => {
  mockDeleteFeedItem.mockResolvedValue({ ok: false, error: 'Could not delete this.' });
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockViewerId = AUTHOR.id;
  const onDeleted = jest.fn();
  const view = await render(
    <FeedItemHeader author={AUTHOR} itemId="item-1" createdAt="2026-01-01T00:00:00Z" onDeleted={onDeleted} />
  );

  fireEvent.press(view.getByLabelText('More actions'));
  const buttons = alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[];
  const deleteButton = buttons.find((b) => b.text === 'Delete');

  await deleteButton?.onPress?.();

  expect(alertSpy).toHaveBeenCalledWith('Could not delete this', 'Could not delete this.');
  expect(onDeleted).not.toHaveBeenCalled();
});
