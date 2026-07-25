/// <reference types="jest" />
import type { FeedProgressUpdate } from '@feedforward/shared';
import { render } from '@testing-library/react-native';

// Phase 7, Task 7.3 — proves ProgressUpdateCard wires
// progress_update.purpose into PurposeBadge, alongside its own always-on
// "Progress update" badge (a separate concern, not merged with this one —
// see purpose-badge.tsx's own comment). See feed-card.purpose.test.tsx
// for why this is scoped to the wiring, not PurposeBadge's own logic.
jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return {
    ...actual,
    isFeatureEnabled: (flag: string) => (flag === 'post_purposes_v1' ? true : actual.isFeatureEnabled(flag)),
  };
});

jest.mock('@/lib/feed-context', () => ({
  useFeed: () => ({ toggleBookmark: jest.fn() }),
}));

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ session: null }),
}));

jest.mock('@/lib/use-blocks', () => ({
  useBlockUser: () => ({ blockUser: jest.fn() }),
}));

// expo-video's real module fails at import time in this Jest environment
// (see feed-media.video.test.tsx) — feed-media is a transitive import via
// progress-update-media.tsx, so it's stubbed here the same way
// feed-card.purpose.test.tsx stubs it directly. This suite's fixture uses
// media: [] anyway, so no real media rendering is exercised either way.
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

test('renders the canonical purpose label alongside the always-on "Progress update" badge', async () => {
  const view = await render(<ProgressUpdateCard progressUpdate={{ ...BASE_UPDATE, purpose: 'question' }} isActive={false} />);
  expect(view.getByText('Progress update')).toBeTruthy();
  expect(view.getByText('Question')).toBeTruthy();
});

test('renders only the "Progress update" badge, no purpose label, when purpose is unset', async () => {
  const view = await render(<ProgressUpdateCard progressUpdate={BASE_UPDATE} isActive={false} />);
  expect(view.getByText('Progress update')).toBeTruthy();
  expect(view.queryByText('Question')).toBeNull();
});
