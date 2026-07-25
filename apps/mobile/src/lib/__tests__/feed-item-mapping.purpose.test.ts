/// <reference types="jest" />
import type { FeedItemRpcRow } from '../feed-item-mapping';
import { mapRpcRowToFeedItem } from '../feed-item-mapping';

// Phase 7, Task 7.3 — this is the first dedicated test for
// mapRpcRowToFeedItem; earlier suites (feed-context.toggle.test.tsx,
// use-video-feed.test.ts) stub it entirely rather than exercising its real
// mapping logic. Scoped narrowly to the new `purpose` field's round-trip
// through the post and progress_update arms — not a full re-test of every
// other field this mapper already handles.

const BASE_ENVELOPE = {
  id: 'item-1',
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

function postRow(purpose: unknown): FeedItemRpcRow {
  return {
    ...BASE_ENVELOPE,
    kind: 'post',
    payload: {
      format: 'text',
      caption: 'hello',
      status: 'published',
      purpose,
      like_count: 0,
      comment_count: 0,
      bookmark_count: 0,
      repost_count: 0,
      share_count: 0,
      liked: false,
      bookmarked: false,
      media: [],
    },
  };
}

function progressUpdateRow(purpose: unknown): FeedItemRpcRow {
  return {
    ...BASE_ENVELOPE,
    kind: 'progress_update',
    payload: {
      body: 'made progress',
      goal_label: null,
      stage_from: null,
      stage_to: null,
      purpose,
      bookmarked: false,
      comment_count: 0,
      media: [],
    },
  };
}

test('a post payload with a purpose set maps it onto FeedPost.purpose', () => {
  const item = mapRpcRowToFeedItem(postRow('milestone'));
  expect(item?.kind).toBe('post');
  if (item?.kind === 'post') expect(item.post.purpose).toBe('milestone');
});

test('a post payload with purpose: null maps to FeedPost.purpose === null, not undefined', () => {
  const item = mapRpcRowToFeedItem(postRow(null));
  expect(item?.kind).toBe('post');
  if (item?.kind === 'post') expect(item.post.purpose).toBeNull();
});

test('a progress_update payload with a purpose set maps it onto FeedProgressUpdate.purpose', () => {
  const item = mapRpcRowToFeedItem(progressUpdateRow('question'));
  expect(item?.kind).toBe('progress_update');
  if (item?.kind === 'progress_update') expect(item.progress_update.purpose).toBe('question');
});

test('a progress_update payload with purpose: null maps to FeedProgressUpdate.purpose === null', () => {
  const item = mapRpcRowToFeedItem(progressUpdateRow(null));
  expect(item?.kind).toBe('progress_update');
  if (item?.kind === 'progress_update') expect(item.progress_update.purpose).toBeNull();
});
