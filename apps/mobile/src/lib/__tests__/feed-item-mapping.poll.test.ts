/// <reference types="jest" />
import type { FeedItemRpcRow } from '../feed-item-mapping';
import { mapRpcRowToFeedItem, resolveMediaUrls } from '../feed-item-mapping';

// Task 10.9 — the poll kind's own mapping/media-resolution round trip,
// closing the gap feed-item-mapping.ts's own default case previously
// warned about and dropped silently (confirmed in this task's own
// planning: zero poll rows ever reached any feed before this).

jest.mock('@/lib/supabase', () => ({
  supabase: {
    storage: {
      from: jest.fn(),
    },
  },
}));

// eslint-disable-next-line import/first -- must follow the jest.mock call above
import { supabase } from '@/lib/supabase';

const mockStorageFrom = supabase!.storage.from as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
});

const BASE_ENVELOPE = {
  id: 'poll-1',
  author_id: 'author-1',
  status: 'published' as const,
  visibility: 'network' as const,
  goal_category: null,
  obstacle_tag_slugs: null,
  intent_slugs: null,
  skill_tags: null,
  location_slug: null,
  language: null,
  seq: 1,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  author_username: 'author',
  author_display_name: 'Author',
  author_avatar_path: null,
  author_is_private: false,
};

function pollRow(overrides?: { closed_at?: string | null; media?: unknown[] }): FeedItemRpcRow {
  return {
    ...BASE_ENVELOPE,
    kind: 'poll',
    payload: {
      question: 'Should I launch this week?',
      closed_at: overrides?.closed_at ?? null,
      comment_count: 3,
      media: overrides?.media ?? [],
    },
  };
}

describe('mapRpcRowToFeedItem — poll', () => {
  test('maps a poll payload onto FeedPoll, including closed_at and comment_count', () => {
    const item = mapRpcRowToFeedItem(pollRow());
    expect(item?.kind).toBe('poll');
    if (item?.kind === 'poll') {
      expect(item.poll.question).toBe('Should I launch this week?');
      expect(item.poll.closed_at).toBeNull();
      expect(item.poll.comment_count).toBe(3);
      expect(item.poll.author_id).toBe('author-1');
    }
  });

  test('a closed poll maps closed_at as a real timestamp, not null', () => {
    const item = mapRpcRowToFeedItem(pollRow({ closed_at: '2026-02-01T00:00:00Z' }));
    expect(item?.kind).toBe('poll');
    if (item?.kind === 'poll') expect(item.poll.closed_at).toBe('2026-02-01T00:00:00Z');
  });

  test('maps poll media with url/poster_url initialised to null, pending resolution', () => {
    const item = mapRpcRowToFeedItem(
      pollRow({ media: [{ id: 'm1', position: 0, media_type: 'image', storage_path: 'a/b/poll/x.jpg', poster_path: null, width: 800, height: 600, duration_ms: null }] })
    );
    expect(item?.kind).toBe('poll');
    if (item?.kind === 'poll') {
      expect(item.poll.media).toEqual([
        {
          id: 'm1',
          position: 0,
          media_type: 'image',
          storage_path: 'a/b/poll/x.jpg',
          poster_path: null,
          width: 800,
          height: 600,
          duration_ms: null,
          url: null,
          poster_url: null,
        },
      ]);
    }
  });
});

describe('resolveMediaUrls — poll', () => {
  test('signs poll media against the recommendation-media bucket (Task 10.3\'s reused bucket), not a dedicated one', async () => {
    mockStorageFrom.mockReturnValue({
      createSignedUrls: jest.fn().mockResolvedValue({
        data: [{ path: 'a/b/poll/x.jpg', signedUrl: 'https://signed/x.jpg' }],
        error: null,
      }),
    });

    const item = mapRpcRowToFeedItem(
      pollRow({ media: [{ id: 'm1', position: 0, media_type: 'image', storage_path: 'a/b/poll/x.jpg', poster_path: null, width: 800, height: 600, duration_ms: null }] })
    )!;

    const [resolved] = await resolveMediaUrls([item]);

    expect(mockStorageFrom).toHaveBeenCalledWith('recommendation-media');
    expect(resolved.kind).toBe('poll');
    if (resolved.kind === 'poll') expect(resolved.poll.media[0].url).toBe('https://signed/x.jpg');
  });

  test('a text-only poll (no media) never calls signing at all', async () => {
    const item = mapRpcRowToFeedItem(pollRow())!;
    await resolveMediaUrls([item]);
    expect(mockStorageFrom).not.toHaveBeenCalled();
  });
});
