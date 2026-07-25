/// <reference types="jest" />
import { fireEvent, render } from '@testing-library/react-native';
import { Alert } from 'react-native';

import type { Comment } from '@/lib/use-comments';

import { CommentRow } from '../comment-row';

// F9.5 — no test existed for this component before F9.5. Covers the new
// author-only Delete option: confirmation, offline protection, and the
// success/failure result surfaced back through onDelete.

const mockRouterPush = jest.fn();
let mockIsOnline = true;
let mockViewerId = 'author-1';

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/hooks/use-network-status', () => ({
  useNetworkStatus: () => ({ isOnline: mockIsOnline }),
}));

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ session: { user: { id: mockViewerId } } }),
}));

const mockConfirm = jest.fn();
jest.mock('@/lib/confirm-action', () => ({
  confirmDestructiveAction: (...args: unknown[]) => mockConfirm(...args),
}));

jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockRouterPush(...args) },
}));

const COMMENT: Comment = {
  id: 'comment-1',
  author: { id: 'author-1', username: 'author', display_name: 'Author', avatar_path: null },
  body: 'Great idea!',
  created_at: '2026-01-01T00:00:00Z',
  seq: 1,
  acknowledged: false,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockIsOnline = true;
  mockViewerId = 'author-1';
  mockConfirm.mockResolvedValue(true);
});

test('the comment author sees a Delete option in the more-actions menu', async () => {
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const view = await render(<CommentRow comment={COMMENT} onDelete={jest.fn()} />);

  fireEvent.press(view.getByLabelText('More actions'));
  const buttons = alertSpy.mock.calls[0]?.[2] as { text: string }[];
  expect(buttons.some((b) => b.text === 'Delete comment')).toBe(true);
});

test('no more-actions button renders for the author when onDelete is not provided', async () => {
  const view = await render(<CommentRow comment={COMMENT} />);
  expect(view.queryByLabelText('More actions')).toBeNull();
});

test('deleting requires confirmation, then calls onDelete', async () => {
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const onDelete = jest.fn().mockResolvedValue({ ok: true });
  const view = await render(<CommentRow comment={COMMENT} onDelete={onDelete} />);

  fireEvent.press(view.getByLabelText('More actions'));
  const buttons = alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[];
  const deleteButton = buttons.find((b) => b.text === 'Delete comment');

  await deleteButton?.onPress?.();

  expect(mockConfirm).toHaveBeenCalledTimes(1);
  expect(onDelete).toHaveBeenCalledWith('comment-1');
});

test('declining the confirmation never calls onDelete', async () => {
  mockConfirm.mockResolvedValue(false);
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const onDelete = jest.fn();
  const view = await render(<CommentRow comment={COMMENT} onDelete={onDelete} />);

  fireEvent.press(view.getByLabelText('More actions'));
  const buttons = alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[];
  const deleteButton = buttons.find((b) => b.text === 'Delete comment');

  await deleteButton?.onPress?.();

  expect(onDelete).not.toHaveBeenCalled();
});

test('deleting while offline shows a friendly alert and never calls onDelete', async () => {
  mockIsOnline = false;
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const onDelete = jest.fn();
  const view = await render(<CommentRow comment={COMMENT} onDelete={onDelete} />);

  fireEvent.press(view.getByLabelText('More actions'));
  const buttons = alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[];
  const deleteButton = buttons.find((b) => b.text === 'Delete comment');

  await deleteButton?.onPress?.();

  expect(onDelete).not.toHaveBeenCalled();
  expect(alertSpy).toHaveBeenCalledWith("You're offline", 'Connect to the internet to delete this comment.');
});

test('a failed delete surfaces a friendly alert', async () => {
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const onDelete = jest.fn().mockResolvedValue({ ok: false, error: 'Could not delete this comment.' });
  const view = await render(<CommentRow comment={COMMENT} onDelete={onDelete} />);

  fireEvent.press(view.getByLabelText('More actions'));
  const buttons = alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[];
  const deleteButton = buttons.find((b) => b.text === 'Delete comment');

  await deleteButton?.onPress?.();

  expect(alertSpy).toHaveBeenCalledWith('Could not delete this comment', 'Could not delete this comment.');
});

test('a non-author viewer sees Report comment instead of Delete', async () => {
  mockViewerId = 'viewer-2';
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const view = await render(<CommentRow comment={COMMENT} onDelete={jest.fn()} />);

  fireEvent.press(view.getByLabelText('More actions'));
  const buttons = alertSpy.mock.calls[0]?.[2] as { text: string }[];
  expect(buttons.some((b) => b.text === 'Report comment')).toBe(true);
  expect(buttons.some((b) => b.text === 'Delete comment')).toBe(false);
});
