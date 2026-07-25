/// <reference types="jest" />
import { fireEvent, render } from '@testing-library/react-native';

// See discover.video-feed-entry-disabled.test.tsx for why the flag's two
// states are split across two files (a static per-file mock, matching the
// existing video_posts_v1 test pattern) rather than one file flipping the
// mock between tests, and why FeedItemCard is stubbed.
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
    isFeatureEnabled: (flag: string) => (flag === 'video_feed_v1' ? true : actual.isFeatureEnabled(flag)),
  };
});

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import DiscoverScreen from '../discover';

test('the video-feed entry point is rendered when video_feed_v1 is enabled, and pressing it navigates to /video-feed', async () => {
  const view = await render(<DiscoverScreen />);
  const entry = view.getByText('Watch videos');
  expect(entry).toBeTruthy();

  await fireEvent.press(entry);
  expect(mockPush).toHaveBeenCalledWith('/video-feed');
});
