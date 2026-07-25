/// <reference types="jest" />
import { render } from '@testing-library/react-native';

// Only the feature-flag check and the router boundary are mocked — the
// smallest surface needed to test Task 4.4's drill-in row, matching the
// existing static-per-file jest.mock('@feedforward/shared', ...) pattern
// already used for video_posts_v1 in post.poster.test.tsx/
// post.replace.test.tsx (a single jest.resetModules()-based file trying
// to flip the flag between true/false was tried first and rejected: it
// re-requires 'react' itself on reset, producing two live React
// instances and "invalid hook call" errors unrelated to this feature —
// two small static-mock files, one per flag value, sidesteps that
// entirely and needs no new test-infrastructure).
//
// FeedItemCard is stubbed only because discover.tsx imports it
// transitively down to feed-media.tsx's expo-video import, which fails at
// module-load time in this Jest environment — the same pre-existing,
// environment-level constraint disclosed in the Task 4.3 follow-up. With
// an empty search query, useSearch()'s own effect is a genuine no-op (see
// its own source) and content is always [], so FeedItemCard never
// actually renders regardless — both are left otherwise real/unmocked.
const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
}));

jest.mock('@/components/feed/feed-item-card', () => ({
  FeedItemCard: () => null,
}));

jest.mock('@feedforward/shared', () => {
  const actual = jest.requireActual('@feedforward/shared');
  return {
    ...actual,
    isFeatureEnabled: (flag: string) => (flag === 'video_feed_v1' ? false : actual.isFeatureEnabled(flag)),
  };
});

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import DiscoverScreen from '../discover';

test('the video-feed entry point is absent when video_feed_v1 is disabled', async () => {
  const view = await render(<DiscoverScreen />);
  expect(view.queryByText('Watch videos')).toBeNull();
  expect(mockPush).not.toHaveBeenCalled();
});
