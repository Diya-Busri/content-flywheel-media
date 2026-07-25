/// <reference types="jest" />
import type { FeedPoll } from '@feedforward/shared';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

const mockRespondToPoll = jest.fn();
const mockClosePoll = jest.fn();
const mockGetPollAnalytics = jest.fn();
const mockGetPollCommunityInvitation = jest.fn().mockResolvedValue([]);
const mockJoin = jest.fn();
const mockConfirmDestructiveAction = jest.fn();
let mockIsOnline = true;

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('@/hooks/use-network-status', () => ({
  useNetworkStatus: () => ({ isOnline: mockIsOnline }),
}));

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ session: { user: { id: 'viewer-1' } } }),
}));

jest.mock('@/lib/confirm-action', () => ({
  confirmDestructiveAction: (...args: unknown[]) => mockConfirmDestructiveAction(...args),
}));

jest.mock('@/lib/use-communities', () => ({
  useCommunityActions: () => ({ join: mockJoin }),
}));

jest.mock('@/lib/use-polls', () => ({
  respondToPoll: (...args: unknown[]) => mockRespondToPoll(...args),
  closePoll: (...args: unknown[]) => mockClosePoll(...args),
  getPollAnalytics: (...args: unknown[]) => mockGetPollAnalytics(...args),
  getPollCommunityInvitation: (...args: unknown[]) => mockGetPollCommunityInvitation(...args),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
}));

// Stubbed the same way progress-update-card.purpose.test.tsx stubs it —
// expo-video (a transitive import) fails at import time in this Jest
// environment. Nothing here exercises real media rendering either way.
jest.mock('../feed-media', () => ({
  SingleImageMedia: () => null,
}));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import { PollCard } from '../poll-card';

const BASE_POLL: FeedPoll = {
  id: 'poll-1',
  author_id: 'author-1',
  author: { id: 'author-1', username: 'author', display_name: 'Author', avatar_path: null, is_private: false },
  question: 'Should I launch this week?',
  closed_at: null,
  comment_count: 2,
  media: [],
  created_at: '2026-01-01T00:00:00Z',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockGetPollCommunityInvitation.mockResolvedValue([]);
  mockIsOnline = true;
});

test('renders the question and the Poll badge', async () => {
  const view = await render(<PollCard poll={BASE_POLL} />);
  expect(view.getByText('Should I launch this week?')).toBeTruthy();
  expect(view.getByText('Poll')).toBeTruthy();
});

test('shows all four response options when not yet responded and not closed', async () => {
  const view = await render(<PollCard poll={BASE_POLL} />);
  expect(view.getByText('Yes')).toBeTruthy();
  expect(view.getByText('Maybe')).toBeTruthy();
  expect(view.getByText('No')).toBeTruthy();
  expect(view.getByText('Feedback')).toBeTruthy();
});

test('tapping Yes calls respondToPoll and switches to a "you responded" state', async () => {
  mockRespondToPoll.mockResolvedValue({ ok: true });
  const view = await render(<PollCard poll={BASE_POLL} />);

  await fireEvent.press(view.getByText('Yes'));

  await waitFor(() => expect(mockRespondToPoll).toHaveBeenCalledWith('poll-1', 'yes', undefined));
  await waitFor(() => expect(view.getByText('You responded: Yes')).toBeTruthy());
  expect(view.queryByText('Maybe')).toBeNull();
});

test('a rejected response (e.g. an attempted vote change) surfaces the RPC error and stays on the response buttons', async () => {
  mockRespondToPoll.mockResolvedValue({
    ok: false,
    error: 'You have already responded to this poll and cannot change your answer.',
  });
  const view = await render(<PollCard poll={BASE_POLL} />);

  await fireEvent.press(view.getByText('No'));

  await waitFor(() =>
    expect(view.getByText('You have already responded to this poll and cannot change your answer.')).toBeTruthy()
  );
  expect(view.getByText('Yes')).toBeTruthy();
});

test('tapping Feedback reveals a text input rather than submitting immediately', async () => {
  const view = await render(<PollCard poll={BASE_POLL} />);

  await fireEvent.press(view.getByText('Feedback'));

  expect(view.getByPlaceholderText('What would make this better?')).toBeTruthy();
  expect(mockRespondToPoll).not.toHaveBeenCalled();
});

test('submitting feedback text calls respondToPoll with the feedback response and text', async () => {
  mockRespondToPoll.mockResolvedValue({ ok: true });
  const view = await render(<PollCard poll={BASE_POLL} />);

  await fireEvent.press(view.getByText('Feedback'));
  await fireEvent.changeText(view.getByPlaceholderText('What would make this better?'), 'Add dark mode first.');
  await fireEvent.press(view.getByText('Submit feedback'));

  await waitFor(() => expect(mockRespondToPoll).toHaveBeenCalledWith('poll-1', 'feedback', 'Add dark mode first.'));
});

test('a yes response triggers a community-invitation lookup, and joining calls useCommunityActions().join', async () => {
  mockRespondToPoll.mockResolvedValue({ ok: true });
  mockGetPollCommunityInvitation.mockResolvedValue([{ id: 'c1', name: 'Indie Hackers', slug: 'indie-hackers' }]);
  mockJoin.mockResolvedValue({ ok: true });
  const view = await render(<PollCard poll={BASE_POLL} />);

  await fireEvent.press(view.getByText('Yes'));
  await waitFor(() => expect(mockGetPollCommunityInvitation).toHaveBeenCalledWith('author-1', 'yes', 'viewer-1'));
  await waitFor(() => expect(view.getByText('Join Indie Hackers?')).toBeTruthy());

  await fireEvent.press(view.getByText('Join'));
  await waitFor(() => expect(mockJoin).toHaveBeenCalledWith('c1'));
  await waitFor(() => expect(view.getByText('Joined')).toBeTruthy());
});

test('a no response never triggers the community-invitation lookup', async () => {
  mockRespondToPoll.mockResolvedValue({ ok: true });
  const view = await render(<PollCard poll={BASE_POLL} />);

  await fireEvent.press(view.getByText('No'));
  await waitFor(() => expect(view.getByText('You responded: No')).toBeTruthy());
  expect(mockGetPollCommunityInvitation).not.toHaveBeenCalled();
});

test('a closed poll shows a closed indicator and no response buttons', async () => {
  const view = await render(<PollCard poll={{ ...BASE_POLL, closed_at: '2026-02-01T00:00:00Z' }} />);
  expect(view.getByText('This poll is closed.')).toBeTruthy();
  expect(view.queryByText('Yes')).toBeNull();
});

test('a non-author viewer sees no owner controls', async () => {
  const view = await render(<PollCard poll={BASE_POLL} />);
  expect(view.queryByText('View results')).toBeNull();
  expect(view.queryByText('Close poll')).toBeNull();
});

test('the poll\'s own author sees owner controls, and viewing results calls getPollAnalytics', async () => {
  mockGetPollAnalytics.mockResolvedValue({
    ok: true,
    data: { yes_count: 2, maybe_count: 1, no_count: 1, feedback_count: 1, total_count: 5 },
  });
  const view = await render(<PollCard poll={{ ...BASE_POLL, author_id: 'viewer-1' }} />);

  expect(view.getByText('View results')).toBeTruthy();
  expect(view.getByText('Close poll')).toBeTruthy();

  await fireEvent.press(view.getByText('View results'));
  await waitFor(() => expect(mockGetPollAnalytics).toHaveBeenCalledWith('poll-1'));
  await waitFor(() => expect(view.getByText('Yes: 2')).toBeTruthy());
  expect(view.getByText('5 responses')).toBeTruthy();
});

test('closing a poll asks for confirmation first, and only calls closePoll if confirmed', async () => {
  mockConfirmDestructiveAction.mockResolvedValue(false);
  const view = await render(<PollCard poll={{ ...BASE_POLL, author_id: 'viewer-1' }} />);

  await fireEvent.press(view.getByText('Close poll'));

  await waitFor(() => expect(mockConfirmDestructiveAction).toHaveBeenCalled());
  expect(mockClosePoll).not.toHaveBeenCalled();
});

test('confirming closes the poll and hides the Close poll control afterward', async () => {
  mockConfirmDestructiveAction.mockResolvedValue(true);
  mockClosePoll.mockResolvedValue({ ok: true });
  const view = await render(<PollCard poll={{ ...BASE_POLL, author_id: 'viewer-1' }} />);

  await fireEvent.press(view.getByText('Close poll'));

  await waitFor(() => expect(mockClosePoll).toHaveBeenCalledWith('poll-1'));
  await waitFor(() => expect(view.getByText('This poll is closed.')).toBeTruthy());
  expect(view.queryByText('Close poll')).toBeNull();
});

test('responding while offline shows a friendly message and never calls respondToPoll', async () => {
  mockIsOnline = false;
  const view = await render(<PollCard poll={BASE_POLL} />);

  await fireEvent.press(view.getByText('Yes'));

  expect(mockRespondToPoll).not.toHaveBeenCalled();
  expect(view.getByText("You're offline. Connect to the internet to respond.")).toBeTruthy();
});

test('closing a poll while offline shows a friendly alert and never calls closePoll', async () => {
  mockIsOnline = false;
  mockConfirmDestructiveAction.mockResolvedValue(true);
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const view = await render(<PollCard poll={{ ...BASE_POLL, author_id: 'viewer-1' }} />);

  await fireEvent.press(view.getByText('Close poll'));

  expect(mockClosePoll).not.toHaveBeenCalled();
  expect(alertSpy).toHaveBeenCalledWith("You're offline", 'Connect to the internet to close this poll.');
});

test('joining a suggested community while offline shows a friendly alert and never calls join', async () => {
  mockRespondToPoll.mockResolvedValue({ ok: true });
  mockGetPollCommunityInvitation.mockResolvedValue([{ id: 'c1', name: 'Indie Hackers', slug: 'indie-hackers' }]);
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const view = await render(<PollCard poll={BASE_POLL} />);

  await fireEvent.press(view.getByText('Yes'));
  await waitFor(() => expect(view.getByText('Join Indie Hackers?')).toBeTruthy());

  // Going offline mid-session doesn't itself re-render the component — a
  // fresh render is needed for it to pick up the mocked hook's new value,
  // the same as it would in the app once useNetworkStatus's own listener
  // fires and updates real state.
  mockIsOnline = false;
  await view.rerender(<PollCard poll={BASE_POLL} />);
  await fireEvent.press(view.getByText('Join'));

  expect(mockJoin).not.toHaveBeenCalled();
  expect(alertSpy).toHaveBeenCalledWith("You're offline", 'Connect to the internet to join this community.');
});
