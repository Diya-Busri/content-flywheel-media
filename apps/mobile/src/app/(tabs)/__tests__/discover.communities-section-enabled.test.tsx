/// <reference types="jest" />
import { fireEvent, render } from '@testing-library/react-native';

// Same two-file-per-flag-value convention as discover.video-feed-entry-
// enabled/disabled.test.tsx, for the identical reason documented there.
// useSearch is mocked directly (rather than relying on its own real
// empty-query no-op path) since this test needs actual community result
// data to verify the section renders it.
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
    isFeatureEnabled: (flag: string) => (flag === 'discovery_v2' ? true : actual.isFeatureEnabled(flag)),
  };
});

jest.mock('@/lib/use-search', () => ({
  useSearch: () => ({
    query: 'task-13-verify',
    setQuery: jest.fn(),
    people: [],
    content: [],
    communities: [
      { id: 'c1', name: 'Indie Hackers', slug: 'indie-hackers', description: null, member_count: 3, is_member: false },
    ],
    isSearching: false,
    error: null,
    hasSearched: true,
  }),
}));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import DiscoverScreen from '../discover';

test('the Communities section is rendered when discovery_v2 is enabled, and tapping a result navigates to it', async () => {
  const view = await render(<DiscoverScreen />);
  expect(view.getByText('Communities')).toBeTruthy();
  const row = view.getByText('Indie Hackers');
  expect(row).toBeTruthy();

  fireEvent.press(row);
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/community/[id]', params: { id: 'c1' } });
});
