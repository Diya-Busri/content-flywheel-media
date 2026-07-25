/// <reference types="jest" />
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import type { Comment } from '@/lib/use-comments';

// F5 (Year 1.5 frontend audit) — no test existed for this screen before
// F5. Covers the new Try again retry button (refresh() is a new addition
// to useComments, mirroring useProfile's/useCommunity's own shape) and
// the new offline pre-check on posting a comment. This is the shared
// comment thread for Opportunity/Help Request/Poll (three of F5's four
// target kinds).

const mockAddComment = jest.fn();
const mockDeleteComment = jest.fn();
const mockRefresh = jest.fn();
let mockIsOnline = true;
let mockIsLoading = false;
let mockLoadError: string | null = null;
let mockComments: Comment[] = [];

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/hooks/use-network-status', () => ({
  useNetworkStatus: () => ({ isOnline: mockIsOnline }),
}));

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ session: { user: { id: 'author-1' } } }),
}));

const mockConfirm = jest.fn().mockResolvedValue(true);
jest.mock('@/lib/confirm-action', () => ({
  confirmDestructiveAction: (...args: unknown[]) => mockConfirm(...args),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: () => ({ feedItemId: 'item-1' }),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('@/lib/use-comments', () => ({
  useComments: () => ({
    comments: mockComments,
    isLoading: mockIsLoading,
    isLoadingMore: false,
    hasMore: false,
    error: mockLoadError,
    isSubmitting: false,
    isItemAuthor: false,
    refresh: mockRefresh,
    loadMore: jest.fn(),
    addComment: mockAddComment,
    deleteComment: mockDeleteComment,
    toggleAcknowledgment: jest.fn(),
  }),
}));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import CommentsScreen from '../[feedItemId]';

beforeEach(() => {
  jest.clearAllMocks();
  mockIsOnline = true;
  mockIsLoading = false;
  mockLoadError = null;
  mockComments = [];
  mockAddComment.mockResolvedValue({ ok: true });
  mockDeleteComment.mockResolvedValue({ ok: true });
  mockConfirm.mockResolvedValue(true);
});

test('a load failure shows the friendly error and a Try again button that calls refresh', async () => {
  mockLoadError = 'Could not load comments.';
  const view = await render(<CommentsScreen />);
  expect(view.getByText('Could not load comments.')).toBeTruthy();

  await fireEvent.press(view.getByText('Try again'));
  expect(mockRefresh).toHaveBeenCalledTimes(1);
});

test('shows an empty state when there are no comments', async () => {
  const view = await render(<CommentsScreen />);
  expect(view.getByText('No comments yet. Be the first to comment.')).toBeTruthy();
});

test('posting while offline shows a friendly message and never calls addComment', async () => {
  mockIsOnline = false;
  const view = await render(<CommentsScreen />);

  await fireEvent.changeText(view.getByPlaceholderText('Write a comment...'), 'Great idea!');
  await fireEvent.press(view.getByLabelText('Post comment'));

  expect(mockAddComment).not.toHaveBeenCalled();
  expect(view.getByText("You're offline. Connect to the internet to comment.")).toBeTruthy();
});

test('posting while online calls addComment and clears the draft', async () => {
  const view = await render(<CommentsScreen />);

  const input = view.getByPlaceholderText('Write a comment...');
  await fireEvent.changeText(input, 'Great idea!');
  await fireEvent.press(view.getByLabelText('Post comment'));

  await waitFor(() => expect(mockAddComment).toHaveBeenCalledWith('Great idea!'));
  await waitFor(() => expect(input.props.value).toBe(''));
});

// F9.5 — the full delete-then-refresh integration: this screen owns
// calling refresh() after a successful deleteComment, the same "surface
// owns its own refresh" split every other delete flow in this phase
// follows. author-1 is both the mocked session user and the comment's
// own author, so CommentRow renders its Delete option.
test('deleting a comment calls deleteComment, then refreshes the list on success', async () => {
  mockComments = [
    {
      id: 'comment-1',
      author: { id: 'author-1', username: 'author', display_name: 'Author', avatar_path: null },
      body: 'Great idea!',
      created_at: '2026-01-01T00:00:00Z',
      seq: 1,
      acknowledged: false,
    },
  ];
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const view = await render(<CommentsScreen />);

  fireEvent.press(view.getByLabelText('More actions'));
  const buttons = alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[];
  const deleteButton = buttons.find((b) => b.text === 'Delete comment');

  await deleteButton?.onPress?.();

  expect(mockDeleteComment).toHaveBeenCalledWith('comment-1');
  await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
});
