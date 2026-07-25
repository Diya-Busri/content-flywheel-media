/// <reference types="jest" />
import { render } from '@testing-library/react-native';

// Frontend audit F2 (Year 1.5) — an honest signal for search_users'/
// search_feed_items'/search_communities' shared "first page only"
// limitation: a category returning exactly resultLimit items shows a
// "showing top N" note; fewer items shows nothing extra. Uses the People
// category (Profile rows are far cheaper to construct than FeedItem
// rows) for both cases.

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
}));

jest.mock('@/components/feed/feed-item-card', () => ({
  FeedItemCard: () => null,
}));

function person(n: number) {
  return { id: `p${n}`, username: `user${n}`, display_name: `User ${n}`, avatar_path: null, is_private: false };
}

const mockUseSearch = jest.fn();

jest.mock('@/lib/use-search', () => ({
  useSearch: () => mockUseSearch(),
}));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import DiscoverScreen from '../discover';

function baseReturn(peopleCount: number) {
  return {
    query: 'user',
    setQuery: jest.fn(),
    people: Array.from({ length: peopleCount }, (_, i) => person(i)),
    content: [],
    communities: [],
    isSearching: false,
    error: null,
    hasSearched: true,
    isOnline: true,
    retry: jest.fn(),
    resultLimit: 20,
  };
}

test('exactly resultLimit people shows the "showing top N" note', async () => {
  mockUseSearch.mockReturnValue(baseReturn(20));
  const view = await render(<DiscoverScreen />);
  expect(view.getByText('Showing top 20 results — refine your search to narrow this down.')).toBeTruthy();
});

test('fewer than resultLimit people shows no such note', async () => {
  mockUseSearch.mockReturnValue(baseReturn(19));
  const view = await render(<DiscoverScreen />);
  expect(view.queryByText('Showing top 20 results — refine your search to narrow this down.')).toBeNull();
});
