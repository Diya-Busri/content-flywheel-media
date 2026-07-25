/// <reference types="jest" />
import { render } from '@testing-library/react-native';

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
    isFeatureEnabled: (flag: string) => (flag === 'discovery_v2' ? false : actual.isFeatureEnabled(flag)),
  };
});

// useSearch still returns community results here (as it would if a stale
// client somehow had discovery_v2 data cached) — the point of this test
// is that the screen itself never renders them while the flag is off,
// not that the hook never fetches them.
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

test('the Communities section is absent when discovery_v2 is disabled, even if community data is present', async () => {
  const view = await render(<DiscoverScreen />);
  expect(view.queryByText('Communities')).toBeNull();
  expect(view.queryByText('Indie Hackers')).toBeNull();
});
