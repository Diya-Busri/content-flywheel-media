/// <reference types="jest" />
import { render } from '@testing-library/react-native';

import { MomentumSummary } from '../momentum-summary';
import { useWeeklyReview } from '@/lib/use-weekly-review';

jest.mock('@/lib/use-weekly-review');

const mockUseWeeklyReview = useWeeklyReview as jest.MockedFunction<typeof useWeeklyReview>;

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
