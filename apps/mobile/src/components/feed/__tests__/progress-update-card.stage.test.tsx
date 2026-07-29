/// <reference types="jest" />
import type { FeedProgressUpdate } from '@feedforward/shared';
import { render } from '@testing-library/react-native';

// Proves ProgressBadge surfaces the journey stage: the current stage on
// every goal-linked update, and the from → to arrow on a stage advance.

jest.mock('@/lib/feed-context', () => ({
  useFeed: () => ({ toggleBookmark: jest.fn() }),
}));

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ session: null }),
}));

jest.mock('@/lib/use-blocks', () => ({
  useBlockUser: () => ({ blockUser: jest.fn() }),
}));

jest.mock('../feed-media', () => ({
  CarouselMedia: () => null,
  SingleImageMedia: () => null,
  VideoMedia: () => null,
}));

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

test('shows the current stage on a normal (non-transition) goal-linked update', async () => {
  const view = await render(
    <ProgressUpdateCard
      progressUpdate={{ ...BASE_UPDATE, goal_label: 'Launch the beta', stage_to: 'building' }}
      isActive={false}
    />
  );
  expect(view.getByText(/Launch the beta · building/)).toBeTruthy();
});

test('surfaces a stage advance as a distinct "Advanced to" highlight, not an inline arrow', async () => {
  const view = await render(
    <ProgressUpdateCard
      progressUpdate={{ ...BASE_UPDATE, goal_label: 'Launch the beta', stage_from: 'exploring', stage_to: 'building' }}
      isActive={false}
    />
  );
  expect(view.getByText('Advanced to building')).toBeTruthy();
  // The goal still shows on the progress badge, but the arrow is gone —
  // the advance highlight carries the stage news now.
  expect(view.getByText(/Launch the beta/)).toBeTruthy();
  expect(view.queryByText(/→/)).toBeNull();
});

test('shows no stage detail when no goal is linked', async () => {
  const view = await render(<ProgressUpdateCard progressUpdate={BASE_UPDATE} isActive={false} />);
  expect(view.getByText('Progress update')).toBeTruthy();
  expect(view.queryByText(/building|exploring|→/)).toBeNull();
});
