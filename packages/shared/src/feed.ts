/**
 * Post/feed domain configuration and pure helpers — mirrors goals.ts's role
 * for the goal domain. Format/status/media-type lists are shared between
 * client validation (validation.ts's createPostSchema) and documented as
 * the source of truth the create_post RPC's own server-side check mirrors,
 * so a client can't bypass the rule with a raw insert.
 */

export const POST_FORMATS = ["video", "photo", "carousel", "text"] as const;
export type PostFormat = (typeof POST_FORMATS)[number];

export function isKnownPostFormat(format: string): format is PostFormat {
  return (POST_FORMATS as readonly string[]).includes(format);
}

export const POST_STATUSES = ["published", "deleted"] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

export const MEDIA_TYPES = ["image", "video"] as const;
export type MediaType = (typeof MEDIA_TYPES)[number];

export const FOLLOW_STATUSES = ["pending", "accepted"] as const;
export type FollowStatus = (typeof FOLLOW_STATUSES)[number];

/**
 * Matches public.feed_items.kind's CHECK constraint. 'post', 'progress_
 * update' and 'recommendation' have a corresponding FeedItem variant and
 * RPC union arm today — 'poll'/'opportunity'/'help_request' are added one
 * at a time as each kind ships (see the Opportunity Feed architecture
 * plan's phased rollout), never all at once ahead of need.
 */
export const FEED_ITEM_KINDS = [
  "post",
  "poll",
  "opportunity",
  "help_request",
  "progress_update",
  "recommendation",
] as const;
export type FeedItemKind = (typeof FEED_ITEM_KINDS)[number];

/** Matches public.feed_items.status. Broader than PostStatus — a feed item
 * can be 'flagged' (excluded from cross-network discovery, still visible to
 * its own follow network) independently of whatever public.posts.status
 * says for a 'post'-kind item. */
export const FEED_ITEM_STATUSES = ["published", "deleted", "flagged"] as const;
export type FeedItemStatus = (typeof FEED_ITEM_STATUSES)[number];

/** Matches public.feed_items.visibility. 'network' = self + accepted-follow
 * only, matching today's post behaviour. 'discoverable' = additionally
 * eligible for cross-network discovery, gated by relevance/trust checks in
 * feed_items_is_visible_to — see get_opportunity_feed. Following boosts
 * ranking for a discoverable item; it does not gate visibility the way it
 * does for 'network' items. */
export const FEED_ITEM_VISIBILITIES = ["network", "discoverable"] as const;
export type FeedItemVisibility = (typeof FEED_ITEM_VISIBILITIES)[number];

/**
 * The two "listing" kinds — Opportunity and Help Request. Each has its own
 * detail table (opportunities/help_requests) and its own FeedItem variant,
 * deliberately kept separate rather than merged, but they share one
 * creation RPC (create_feed_listing), one composer component, and one card
 * component — this constant is what lets those shared pieces branch on
 * kind without hardcoding the two string literals everywhere.
 */
export const LISTING_KINDS = ["opportunity", "help_request"] as const;
export type ListingKind = (typeof LISTING_KINDS)[number];

const MAX_MEDIA_ITEMS = 10;

/**
 * How many media items each format requires. `text` posts carry no media;
 * `photo`/`video` are exactly one item; `carousel` is 2+ (a "carousel" of
 * one item is just a photo/video post).
 */
export function isValidMediaCountForFormat(format: PostFormat, mediaCount: number): boolean {
  switch (format) {
    case "text":
      return mediaCount === 0;
    case "photo":
    case "video":
      return mediaCount === 1;
    case "carousel":
      return mediaCount >= 2 && mediaCount <= MAX_MEDIA_ITEMS;
  }
}
