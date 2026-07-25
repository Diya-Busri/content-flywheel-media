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
  "offer",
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
 * The "listing" kinds — Opportunity, Help Request, and (Phase 14) Offer.
 * Each has its own detail table (opportunities/help_requests/offers) and
 * its own FeedItem variant, deliberately kept separate rather than
 * merged, but they share one creation RPC (create_feed_listing) — this
 * constant is what lets that shared RPC-calling code branch on kind
 * without hardcoding the string literals everywhere. Unlike Opportunity/
 * Help Request, Offer does NOT share ListingCard/a plain link_url field
 * (see FeedOffer's own comment) — only creation (ListingComposer,
 * create_feed_listing) is shared three ways; rendering is offer-specific
 * (OfferCard).
 */
export const LISTING_KINDS = ["opportunity", "help_request", "offer"] as const;
export type ListingKind = (typeof LISTING_KINDS)[number];

const MAX_MEDIA_ITEMS = 10;

/**
 * The approved Phase 3 video-length ceiling (Task 3.1/3.2), in
 * milliseconds. Client-side pickers/validators (Task 3.2 onward) must
 * import this rather than hardcoding 60000 — the two enforcement points
 * that actually matter are here and `create_post`'s own migration, which
 * cannot import this TypeScript value and instead hardcodes the identical
 * literal in a named PL/pgSQL constant with a comment pointing back here.
 * Those two numbers are not mechanically single-sourced and must be
 * updated together by hand if this value ever changes — a deliberate,
 * accepted drift risk, the same shape as the `profile-media` bucket's
 * mime-type allowlist living in both `config.toml` and its own migration.
 */
export const MAX_VIDEO_DURATION_MS = 60_000;

/**
 * The existing `post-media` Storage bucket's file-size ceiling, in bytes
 * (50 MiB) — not a new limit, just naming the one already enforced in two
 * places: `supabase/migrations/20260719130500_create_post_media_storage_
 * and_realtime.sql` (the bucket row's own `file_size_limit` value) and
 * `supabase/config.toml`'s `[storage.buckets.post-media]` block. All three
 * numbers must be updated together by hand if this ever changes — the
 * same accepted cross-layer-drift posture as `MAX_VIDEO_DURATION_MS`.
 * Client-side checks using this are a fast pre-check only; Task 3.5 owns
 * authoritative pre-upload validation, since picker metadata doesn't
 * always report file size.
 */
export const MAX_POST_MEDIA_BYTES = 52_428_800;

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
