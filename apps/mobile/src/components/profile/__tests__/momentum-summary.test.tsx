/// <reference types="jest" />
import { render } from '@testing-library/react-native';

import { MomentumSummary } from '../momentum-summary';
import { useProgressActivity } from '@/lib/use-progress-activity';
import { useWeeklyReview } from '@/lib/use-weekly-review';

jest.mock('@/lib/use-weekly-review');
jest.mock('@/lib/use-progress-activity');

const mockUseWeeklyReview = useWeeklyReview as jest.MockedFunction<typeof useWeeklyReview>;
const mockUseProgressActivity = useProgressActivity as jest.MockedFunction<typeof useProgressActivity>;

// The strip is additive; default it to empty so the existing "this week"
// assertions are unaffected, and override only in the strip test.
beforeEach(() => {
  mockUseProgressActivity.mockReturnValue({
    activity: [],
    isLoading: false,
    error: null,
    refresh: jest.fn(),
  } as unknown as ReturnType<typeof useProgressActivity>);
});

// Only progress_summary.progress_updates_count is read; the rest of the
// review document is irrelevant to this element, so a minimal shape is cast
// to the hook's return type.
function mockReview(count: number) {
  mockUseWeeklyReview.mockReturnValue({
    review: {
      period_start: '2026-07-20',
      period_end: '2026-07-27',
      review: { progress_summary: { progress_updates_count: count } },
    },
    isLoading: false,
    error: null,
    refresh: jest.fn(),
  } as unknown as ReturnType<typeof useWeeklyReview>);
}

function mockActivity(counts: number[]) {
  mockUseProgressActivity.mockReturnValue({
    activity: counts.map((c, i) => ({
      bucket_start: `2026-06-0${i + 1}`,
      bucket_end: `2026-06-0${i + 2}`,
      update_count: c,
    })),
    isLoading: false,
    error: null,
    refresh: jest.fn(),
  } as unknown as ReturnType<typeof useProgressActivity>);
}

test('renders nothing while the review is loading', async () => {
  mockUseWeeklyReview.mockReturnValue({
    review: null,
    isLoading: true,
    error: null,
    refresh: jest.fn(),
  } as unknown as ReturnType<typeof useWeeklyReview>);
  const view = await render(<MomentumSummary />);
  expect(view.toJSON()).toBeNull();
});

test('renders nothing when the review is unavailable (e.g. a failed fetch)', async () => {
  mockUseWeeklyReview.mockReturnValue({
    review: null,
    isLoading: false,
    error: 'nope',
    refresh: jest.fn(),
  } as unknown as ReturnType<typeof useWeeklyReview>);
  const view = await render(<MomentumSummary />);
  expect(view.toJSON()).toBeNull();
});

test('shows the count, pluralizing "updates" for more than one', async () => {
  mockReview(3);
  const view = await render(<MomentumSummary />);
  expect(view.getByText('3')).toBeTruthy();
  expect(view.getByText(/progress updates this week/)).toBeTruthy();
});

test('uses the singular "update" for exactly one', async () => {
  mockReview(1);
  const view = await render(<MomentumSummary />);
  expect(view.getByText(/progress update this week/)).toBeTruthy();
});

test('reads a zero week as a gentle "not yet", never a punitive zero', async () => {
  mockReview(0);
  const view = await render(<MomentumSummary />);
  expect(view.getByText('No progress updates yet this week')).toBeTruthy();
});

test('renders no trajectory strip until progress activity is available', async () => {
  mockReview(2);
  // useProgressActivity defaults to empty via beforeEach.
  const view = await render(<MomentumSummary />);
  expect(view.queryAllByTestId('momentum-week')).toHaveLength(0);
});

test('renders one dot per week when progress activity is available', async () => {
  mockReview(2);
  mockActivity([0, 0, 1, 0, 3, 0, 1, 2]);
  const view = await render(<MomentumSummary />);
  expect(view.getAllByTestId('momentum-week')).toHaveLength(8);
});
