/// <reference types="jest" />
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import WeeklyReviewScreen from '../weekly-review';

jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return {
    ...actual,
    isFeatureEnabled: (flag: string) => (flag === 'weekly_review_v1' ? true : actual.isFeatureEnabled(flag)),
  };
});

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => new Proxy({}, { get: () => '#000000' }),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

const mockRecordEvent = jest.fn();
jest.mock('@/lib/use-app-events', () => ({
  useAppEvents: () => ({ recordEvent: mockRecordEvent }),
}));

let mockReview: unknown = null;
let mockIsLoading = false;
let mockError: string | null = null;
const mockRefresh = jest.fn();

jest.mock('@/lib/use-weekly-review', () => ({
  useWeeklyReview: () => ({ review: mockReview, isLoading: mockIsLoading, error: mockError, refresh: mockRefresh }),
}));

const FULL_REVIEW = {
  period_start: '2026-01-01T00:00:00.000Z',
  period_end: '2026-01-08T00:00:00.000Z',
  review: {
    completed_items: [{ id: 'c1', title: 'Wrote first post', completed_at: '2026-01-02T00:00:00.000Z' }],
    outstanding_items: [{ id: 'o1', title: 'Reply to comments', position: 1 }],
    suggested_next_action: { id: 'o1', title: 'Reply to comments', description: 'Engage with your audience' },
    poll_participation: { responded_count: 2, responses: [] },
    community_participation: { communities_joined_count: 1 },
    progress_summary: { progress_updates_count: 3 },
  },
};

const EMPTY_REVIEW = {
  period_start: '2026-01-01T00:00:00.000Z',
  period_end: '2026-01-08T00:00:00.000Z',
  review: {
    completed_items: [],
    outstanding_items: [],
    suggested_next_action: null,
    poll_participation: { responded_count: 0, responses: [] },
    community_participation: { communities_joined_count: 0 },
    progress_summary: { progress_updates_count: 0 },
  },
};

beforeEach(() => {
  mockReview = null;
  mockIsLoading = false;
  mockError = null;
  jest.clearAllMocks();
});

test('records weekly_review_viewed exactly once on mount', async () => {
  mockReview = FULL_REVIEW;
  await render(<WeeklyReviewScreen />);
  await waitFor(() => expect(mockRecordEvent).toHaveBeenCalledWith('weekly_review_viewed'));
  expect(mockRecordEvent).toHaveBeenCalledTimes(1);
});

test('renders the full contract: suggested action, completed, outstanding, and all three summaries', async () => {
  mockReview = FULL_REVIEW;
  const view = await render(<WeeklyReviewScreen />);
  // Appears twice by design: once as the suggested next action card, once
  // in the outstanding-items list — get_weekly_review's own contract
  // makes suggested_next_action the lowest-position outstanding item.
  expect(view.getAllByText('Reply to comments')).toHaveLength(2);
  expect(view.getByText('Engage with your audience')).toBeTruthy();
  expect(view.getByText('Wrote first post')).toBeTruthy();
  expect(view.getByText('2 responses')).toBeTruthy();
  expect(view.getByText('1 community joined')).toBeTruthy();
  expect(view.getByText('3 progress updates')).toBeTruthy();
});

test('empty-state: shows friendly empty copy for every section, no suggested action card', async () => {
  mockReview = EMPTY_REVIEW;
  const view = await render(<WeeklyReviewScreen />);
  expect(view.getByText('Nothing outstanding right now.')).toBeTruthy();
  expect(view.getByText('Nothing completed yet this week.')).toBeTruthy();
  expect(view.getByText('Nothing outstanding.')).toBeTruthy();
  expect(view.getByText('0 responses')).toBeTruthy();
  expect(view.getByText('0 communities joined')).toBeTruthy();
  expect(view.getByText('0 progress updates')).toBeTruthy();
});

test('shows a loading indicator while isLoading is true', async () => {
  mockIsLoading = true;
  const view = await render(<WeeklyReviewScreen />);
  expect(view.queryByText('Nothing outstanding.')).toBeNull();
});

test('shows a friendly error state on failure', async () => {
  mockError = 'Could not load your weekly review.';
  const view = await render(<WeeklyReviewScreen />);
  expect(view.getByText('Could not load your weekly review.')).toBeTruthy();
});

// F6 (Year 1.5 frontend audit) — the error state never had a retry button
// (refresh() already existed on useWeeklyReview; this screen just never
// called it). Matches the same convention every sibling screen's own
// error state already follows (profile/community/blocked-accounts/...).
test('a load failure shows a Try again button that calls refresh', async () => {
  mockError = 'Could not load your weekly review.';
  const view = await render(<WeeklyReviewScreen />);

  await fireEvent.press(view.getByText('Try again'));
  expect(mockRefresh).toHaveBeenCalledTimes(1);
});
