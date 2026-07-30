/// <reference types="jest" />
import { fireEvent, render } from '@testing-library/react-native';

import type { Notification } from '@/lib/notifications-context';

import { NotificationRow } from '../notification-row';

// T1 (last mile before beta) — no test existed for this component before
// T1. Covers the new 'new_like' row (text + tap-through to the liker's
// profile) alongside the existing kinds it must not regress.

const mockRouterPush = jest.fn();

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockRouterPush(...args) },
}));

const ACTOR = { id: 'actor-1', username: 'liker', display_name: 'Liker', avatar_path: null };

function makeNotification(overrides: Partial<Notification>): Notification {
  return {
    id: 'notif-1',
    kind: 'new_like',
    actor: ACTOR,
    feed_item_id: 'post-1',
    body: null,
    read_at: null,
    created_at: new Date().toISOString(),
    seq: 1,
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
});

test('a like renders "<name> cheered your post"', async () => {
  const view = await render(<NotificationRow notification={makeNotification({ kind: 'new_like' })} />);
  expect(view.getByText('Liker cheered your post')).toBeTruthy();
});

test('tapping a like notification opens the liker\'s profile', async () => {
  const view = await render(<NotificationRow notification={makeNotification({ kind: 'new_like' })} />);
  fireEvent.press(view.getByText('Liker cheered your post'));
  expect(mockRouterPush).toHaveBeenCalledWith('/profile/liker');
});

test('a like with no actor still renders and is not tappable', async () => {
  const view = await render(<NotificationRow notification={makeNotification({ kind: 'new_like', actor: null })} />);
  expect(view.getByText('Someone cheered your post')).toBeTruthy();
  fireEvent.press(view.getByText('Someone cheered your post'));
  expect(mockRouterPush).not.toHaveBeenCalled();
});

test('does not regress the existing comment notification', async () => {
  const view = await render(
    <NotificationRow notification={makeNotification({ kind: 'new_comment', feed_item_id: 'post-9' })} />
  );
  expect(view.getByText('Liker commented on something you shared')).toBeTruthy();
  fireEvent.press(view.getByText('Liker commented on something you shared'));
  expect(mockRouterPush).toHaveBeenCalledWith('/comments/post-9');
});
