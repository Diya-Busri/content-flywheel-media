/// <reference types="jest" />
import { render } from '@testing-library/react-native';

// Frontend audit F2 (Year 1.5) — a category with no matches shows an
// explicit "No X found" line instead of silently omitting its section,
// when at least one other category does have results.

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
}));

jest.mock('@/components/feed/feed-item-card', () => ({
  FeedItemCard: () => null,
}));

jest.mock('@/lib/use-search', () => ({
  useSearch: () => ({
    query: 'alice',
    setQuery: jest.fn(),
    people: [],
    content: [
      {
        kind: 'post',
        id: 'p1',
        author: { id: 'a1', username: 'alice', display_name: 'Alice', avatar_path: null, is_private: false },
        status: 'published',
        visibility: 'network',
        goal_category: null,
        obstacle_tag_slugs: [],
        intent_slugs: [],
        skill_tags: [],
        location_slug: null,
        language: null,
        seq: 1,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        post: {
          id: 'p1',
          author_id: 'a1',
          author: { id: 'a1', username: 'alice', display_name: 'Alice', avatar_path: null, is_private: false },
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
          media: [],
        },
      },
    ],
    communities: [],
    isSearching: false,
    error: null,
    hasSearched: true,
    isOnline: true,
    retry: jest.fn(),
    resultLimit: 20,
  }),
}));

// eslint-disable-next-line import/first -- must follow the jest.mock calls above
import DiscoverScreen from '../discover';

test('a category with no matches shows an explicit "not found" line rather than disappearing', async () => {
  const view = await render(<DiscoverScreen />);
  expect(view.getByText('No people found.')).toBeTruthy();
});
