/// <reference types="jest" />
import type { FeedPost } from '@feedforward/shared';
import { render } from '@testing-library/react-native';

// Phase 7, Task 7.3 — proves FeedCard actually wires post.purpose into
// PurposeBadge (the prop-plumbing), not a re-test of PurposeBadge's own
// label-lookup/flag-gating logic, which purpose-badge.test.tsx already
// covers in isolation. FeedCard has no prior test file of any kind; kept
// deliberately narrow (media/engagement rendering stubbed out) rather
// than growing into a full first-time FeedCard suite here.
jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return {
    ...actual,
    isFeatureEnabled: (flag: string) => (flag === 'post_purposes_v1' ? true : actual.isFeatureEnabled(flag)),
  };
});

jest.mock('@/lib/feed-context', () => ({
  useFeed: () => ({ toggleLike: jest.fn(), toggleBookmark: jest.fn(), shareItem: jest.fn() }),
}));

jest.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ session: null }),
}));

jest.mock('@/lib/use-blocks', () => ({
  useBlockUser: () => ({ blockUser: jest.fn() }),
}));

// expo-video's real module fails at import time in this Jest environment
// (see feed-media.video.test.tsx) — FeedMedia is stubbed since this suite
// doesn't exercise media rendering.
jest.mock('../feed-media', () => ({
  FeedMedia: () => null,
}));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import { FeedCard } from '../feed-card';

const BASE_POST: FeedPost = {
  id: 'post-1',
  author_id: 'author-1',
  format: 'text',
  caption: 'hello',
  status: 'published',
  purpose: null,
  community_id: null,
  like_count: 0,
  comment_count: 0,
  bookmark_count: 0,
  repost_count: 0,
  share_count: 0,
  seq: 1,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  liked: false,
  bookmarked: false,
  author: { id: 'author-1', username: 'author', display_name: 'Author', avatar_path: null, is_private: false },
  media: [],
};

test('renders the canonical purpose label when the post has one set', async () => {
  const view = await render(<FeedCard post={{ ...BASE_POST, purpose: 'showcase' }} isActive={false} />);
  expect(view.getByText('Showcase')).toBeTruthy();
});

test('renders no purpose label when the post has none set', async () => {
  const view = await render(<FeedCard post={BASE_POST} isActive={false} />);
  expect(view.queryByText('Showcase')).toBeNull();
  expect(view.queryByText('Idea')).toBeNull();
  expect(view.queryByText('Update')).toBeNull();
  expect(view.queryByText('Milestone')).toBeNull();
  expect(view.queryByText('Question')).toBeNull();
});
