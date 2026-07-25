/// <reference types="jest" />
import type { FeedItemRpcRow } from '../feed-item-mapping';
import { mapRpcRowToFeedItem } from '../feed-item-mapping';

// Phase 14 (Task 14.4/14.8) — the offer kind's own mapping round trip,
// mirroring feed-item-mapping.poll.test.ts's shape. No media resolution
// test (unlike poll) — offers carry no media field at all.

const BASE_ENVELOPE = {
  id: 'offer-1',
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

function offerRow(overrides?: { status?: 'active' | 'archived'; bookmarked?: boolean }): FeedItemRpcRow {
  return {
    ...BASE_ENVELOPE,
    kind: 'offer',
    payload: {
      title: 'Brand strategy consulting',
      description: 'One-on-one sessions to sharpen your brand.',
      ...(overrides?.status !== undefined ? { status: overrides.status } : {}),
      bookmarked: overrides?.bookmarked ?? false,
    },
  };
}

describe('mapRpcRowToFeedItem — offer', () => {
  test('maps an offer payload onto FeedOffer, with no link_url or comment_count fields', () => {
    const item = mapRpcRowToFeedItem(offerRow());
    expect(item?.kind).toBe('offer');
    if (item?.kind === 'offer') {
      expect(item.offer.title).toBe('Brand strategy consulting');
      expect(item.offer.description).toBe('One-on-one sessions to sharpen your brand.');
      expect(item.offer.author_id).toBe('author-1');
      expect(item.offer).not.toHaveProperty('link_url');
      expect(item.offer).not.toHaveProperty('comment_count');
    }
  });

  test('status is undefined when the payload omits it (get_opportunity_feed/search_feed_items arms)', () => {
    const item = mapRpcRowToFeedItem(offerRow());
    expect(item?.kind).toBe('offer');
    if (item?.kind === 'offer') expect(item.offer.status).toBeUndefined();
  });

  test('status is preserved when the payload includes it (get_profile_feed arm)', () => {
    const item = mapRpcRowToFeedItem(offerRow({ status: 'archived' }));
    expect(item?.kind).toBe('offer');
    if (item?.kind === 'offer') expect(item.offer.status).toBe('archived');
  });

  test('maps bookmarked true/false through unchanged', () => {
    const bookmarkedItem = mapRpcRowToFeedItem(offerRow({ bookmarked: true }));
    expect(bookmarkedItem?.kind).toBe('offer');
    if (bookmarkedItem?.kind === 'offer') expect(bookmarkedItem.offer.bookmarked).toBe(true);

    const unbookmarkedItem = mapRpcRowToFeedItem(offerRow({ bookmarked: false }));
    expect(unbookmarkedItem?.kind).toBe('offer');
    if (unbookmarkedItem?.kind === 'offer') expect(unbookmarkedItem.offer.bookmarked).toBe(false);
  });
});
