/**
 * Minimal cross-app domain types. Deliberately small — this grows as real
 * backend complexity (auth, posts, social graph) actually gets built, not
 * ahead of it.
 */

import type { ConsentType } from "./consent";
import type { PostFormat, PostStatus, MediaType, FollowStatus, FeedItemStatus, FeedItemVisibility } from "./feed";
import type { GoalCategory, GoalStage, GoalStatus, MemoryCategory, MemorySource, ObstacleStatus } from "./goals";

/**
 * Matches the public.profiles_public view (and the public-safe columns of
 * public.profiles) — field names are snake_case on purpose, matching what
 * supabase-js returns directly, so no mapping layer is needed. Deliberately
 * excludes date_of_birth, which is never public — see OwnProfile.
 */
export interface Profile {
  id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  avatar_path: string | null;
  is_private: boolean;
  created_at: string;
}

/** The current user's own full profile row, including private fields. */
export interface OwnProfile extends Profile {
  date_of_birth: string | null;
  /** ISO 3166-1 alpha-2 (e.g. GB, US, IN). Not in profiles_public/Profile —
   * no public-facing feature needs it yet. */
  country_code: string | null;
  /** ISO 639-1/639-2 language subtag, captured for future localisation.
   * Not currently used to render any UI. */
  preferred_language: string | null;
  /** Non-null once the user has finished or explicitly skipped goal/intent
   * capture during onboarding — see RootNavigator's guards, which use this
   * (not just profile existence) to decide when onboarding is complete. */
  goal_onboarding_completed_at: string | null;
  updated_at: string;
}

/**
 * Matches public.posts. Field names are snake_case, matching what
 * supabase-js returns directly — see Profile's comment for why. Counter
 * columns (`like_count` etc.) are maintained server-side by triggers, never
 * client-writable — see the counter-column GRANT restriction in the feed
 * migration. `status='deleted'` is a soft-delete; rows are never actually
 * removed by a client.
 */
export interface Post {
  id: string;
  author_id: string;
  format: PostFormat;
  caption: string | null;
  status: PostStatus;
  like_count: number;
  comment_count: number;
  bookmark_count: number;
  repost_count: number;
  share_count: number;
  seq: number;
  created_at: string;
  updated_at: string;
}

/** Matches public.post_media. `position` orders carousel items; `poster_path`
 * is a video's thumbnail frame. `width`/`height` are captured up front so
 * the feed can reserve correct aspect-ratio space before media loads. */
export interface PostMedia {
  id: string;
  post_id: string;
  author_id: string;
  position: number;
  media_type: MediaType;
  storage_path: string;
  poster_path: string | null;
  width: number | null;
  height: number | null;
  duration_ms: number | null;
  created_at: string;
}

/** Matches public.likes. Composite-keyed (post_id, user_id) — existence of
 * a row is the like itself, there is no separate boolean. */
export interface Like {
  post_id: string;
  user_id: string;
  created_at: string;
}

/** Matches public.bookmarks. Same shape/semantics as Like. */
export interface Bookmark {
  post_id: string;
  user_id: string;
  created_at: string;
}

/** Matches public.reposts. Schema exists ahead of reposts appearing as
 * feed entries. Comments no longer have a Post-specific type here — the
 * generic feed_item_comments table (see use-comments.ts on the mobile
 * client) is the single implementation for every kind. */
export interface Repost {
  id: string;
  post_id: string;
  user_id: string;
  comment: string | null;
  created_at: string;
}

/**
 * Matches public.follows. `status` starts 'pending' for a private
 * `followee` and 'accepted' for a public one — enforced by a DB trigger,
 * not the client, since RLS's insert check alone can't stop a client from
 * inserting status='accepted' directly.
 */
export interface Follow {
  follower_id: string;
  followee_id: string;
  status: FollowStatus;
  created_at: string;
  responded_at: string | null;
}

/**
 * Minimal shape any engageable content (a post today; an interactive post
 * or ad later) must satisfy for a shared EngagementRow component to render
 * it — adapted from the apps/web prototype's Engageable interface to this
 * schema's snake_case convention. Post/FeedPost already satisfy this
 * structurally; it exists so components can be typed against the smaller
 * shape rather than the full row.
 */
export interface Engageable {
  id: string;
  like_count: number;
  comment_count: number;
  bookmark_count: number;
  share_count: number;
  liked: boolean;
  bookmarked: boolean;
}

/**
 * Media as returned inside a FeedPost — get_home_feed aggregates
 * post_media rows into this narrower shape server-side (dropping the
 * redundant post_id/author_id/created_at, since those are already known
 * from the parent FeedPost) so a carousel post still returns as exactly
 * one feed row. `url`/`poster_url` are NOT part of the RPC response —
 * the post-media storage bucket is private, so storage_path/poster_path
 * alone aren't directly loadable; the client resolves them to signed
 * URLs after fetching a page (see feed-context.tsx's resolveMediaUrls)
 * and fills these in. Both are null until that resolution completes.
 */
export type FeedPostMedia = Pick<
  PostMedia,
  "id" | "position" | "media_type" | "storage_path" | "poster_path" | "width" | "height" | "duration_ms"
> & {
  url: string | null;
  poster_url: string | null;
};

/**
 * A post as returned by get_home_feed: the base Post row, the viewer's own
 * like/bookmark state (joined server-side — Post itself carries no
 * per-viewer state), and the author's public profile fields (joined from
 * profiles_public, never profiles — see the Home Feed plan's note on why
 * joining profiles directly for another user silently returns nothing).
 */
export interface FeedPost extends Post {
  liked: boolean;
  bookmarked: boolean;
  author: Pick<Profile, "id" | "username" | "display_name" | "avatar_path" | "is_private">;
  /** Ordered by position. */
  media: FeedPostMedia[];
}

/**
 * Fields common to every Opportunity Feed item kind, sourced from the
 * public.feed_items envelope row (see get_opportunity_feed) — everything
 * kind-specific lives on the variant's own payload type instead (FeedPost
 * for 'post', etc.), not folded into this base. `id`/`created_at` etc. here
 * are the envelope row's own values; for 'post' they happen to equal
 * `post.id`/`post.created_at` (feed_items reuses posts.id directly), but
 * the two are conceptually distinct fields, which is why they aren't
 * merged into one flat object.
 */
export interface FeedItemBase {
  id: string;
  author: Pick<Profile, "id" | "username" | "display_name" | "avatar_path" | "is_private">;
  status: FeedItemStatus;
  visibility: FeedItemVisibility;
  goal_category: string | null;
  obstacle_tag_slugs: string[];
  intent_slugs: string[];
  skill_tags: string[];
  location_slug: string | null;
  language: string | null;
  seq: number;
  created_at: string;
  updated_at: string;
}

/**
 * Media as returned inside a FeedProgressUpdate — structurally identical
 * to FeedPostMedia (progress_update_media mirrors post_media's columns
 * exactly), which is what lets the client reuse FeedMedia's carousel/
 * single-image/video rendering pieces directly instead of duplicating
 * them. Kept as its own named type (not a bare alias re-export) for the
 * same per-domain-type clarity every other Feed* type already follows.
 */
export type FeedProgressUpdateMedia = FeedPostMedia;

/**
 * A progress update as returned by get_opportunity_feed. `goal_label` is
 * a snapshot resolved client-side at creation time, never a live join —
 * user_goals' own SELECT RLS is self-only, so a viewer reading someone
 * else's update could never join their goal row anyway. `user_goal_id`
 * is deliberately not exposed here — no actionable use for a foreign
 * UUID other viewers can't query, see the Progress Update architecture
 * plan. No `like_count`/`share_count` — Progress Update never gets a like
 * or share affordance, only bookmark + comment (see feed_item_bookmarks/
 * feed_item_comments), so this does not extend Engageable.
 */
export interface FeedProgressUpdate {
  id: string;
  author_id: string;
  author: Pick<Profile, "id" | "username" | "display_name" | "avatar_path" | "is_private">;
  goal_label: string | null;
  stage_from: GoalStage | null;
  stage_to: GoalStage | null;
  body: string;
  bookmarked: boolean;
  comment_count: number;
  media: FeedProgressUpdateMedia[];
  created_at: string;
}

/**
 * A recommendation's optional image. Deliberately its own minimal shape,
 * not a reuse of FeedPostMedia/FeedProgressUpdateMedia — those exist to
 * support a carousel of ordered, typed (image|video) items; a
 * recommendation carries at most one plain image, so there is no
 * position/media_type/poster_path to represent.
 */
export interface FeedRecommendationImage {
  storage_path: string;
  width: number | null;
  height: number | null;
  url: string | null;
}

/**
 * A recommendation as returned by get_opportunity_feed. No user_goal_id/
 * goal_label the way FeedProgressUpdate has — a recommendation targets a
 * goal *category* (who it's useful for), a direct author selection, not a
 * snapshot of the author's own linked goal. No like_count/share_count —
 * Recommendation never gets a like or share affordance, only bookmark +
 * comment (see feed_item_bookmarks/feed_item_comments), so this does not
 * extend Engageable — same posture as FeedProgressUpdate.
 */
export interface FeedRecommendation {
  id: string;
  author_id: string;
  author: Pick<Profile, "id" | "username" | "display_name" | "avatar_path" | "is_private">;
  title: string;
  reason: string;
  link_url: string | null;
  goal_category: GoalCategory | null;
  image: FeedRecommendationImage | null;
  bookmarked: boolean;
  comment_count: number;
  created_at: string;
}

/**
 * An opportunity as returned by get_opportunity_feed. No like/share
 * affordance — only bookmark + comment, same posture as FeedProgressUpdate/
 * FeedRecommendation, so this does not extend Engageable. Deliberately its
 * own interface, not an alias of FeedHelpRequest, even though the two are
 * structurally identical today — see opportunities/help_requests' own
 * migration comment on why they are separate tables: future divergence is
 * expected, and each kind should be free to grow its own fields without
 * restructuring a shared type.
 */
export interface FeedOpportunity {
  id: string;
  author_id: string;
  author: Pick<Profile, "id" | "username" | "display_name" | "avatar_path" | "is_private">;
  title: string;
  description: string;
  link_url: string | null;
  bookmarked: boolean;
  comment_count: number;
  created_at: string;
}

/**
 * A help request as returned by get_opportunity_feed. See FeedOpportunity's
 * comment — deliberately its own interface, not an alias, despite an
 * identical shape today.
 */
export interface FeedHelpRequest {
  id: string;
  author_id: string;
  author: Pick<Profile, "id" | "username" | "display_name" | "avatar_path" | "is_private">;
  title: string;
  description: string;
  link_url: string | null;
  bookmarked: boolean;
  comment_count: number;
  created_at: string;
}

/**
 * Discriminated union for the Opportunity Feed. Each kind is an additive
 * new variant as it ships (see the Opportunity Feed architecture plan's
 * phased rollout), never a rework of FeedItemBase or of existing
 * consumers. Exhaustive `switch (item.kind)` dispatch (see FeedItemCard)
 * is the payoff for keeping this a real discriminated union rather than
 * one flat optional-everything interface.
 */
export type FeedItem =
  | (FeedItemBase & { kind: "post"; post: FeedPost })
  | (FeedItemBase & { kind: "progress_update"; progress_update: FeedProgressUpdate })
  | (FeedItemBase & { kind: "recommendation"; recommendation: FeedRecommendation })
  | (FeedItemBase & { kind: "opportunity"; opportunity: FeedOpportunity })
  | (FeedItemBase & { kind: "help_request"; help_request: FeedHelpRequest });

export type ConsentSource = 'mobile_signup' | 'web_signup' | 'account_settings';

/**
 * Matches public.legal_consent_events. Immutable — one row per legal
 * acceptance event. `marketing_email_opt_in` here is a snapshot of the
 * user's choice at the moment of *this* event, not their current
 * preference — see MarketingPreference for that. Never exposed publicly.
 */
export interface LegalConsentEvent {
  id: string;
  user_id: string;
  terms_version: string;
  privacy_version: string;
  community_guidelines_version: string;
  accepted_at: string;
  country_code: string | null;
  marketing_email_opt_in: boolean;
  marketing_consent_updated_at: string;
  source: ConsentSource;
  created_at: string;
}

/**
 * Matches public.marketing_preferences. Mutable — one row per user,
 * updated in place (e.g. from Account Settings). This is what a future
 * marketing email provider would query, never legal_consent_events.
 */
export interface MarketingPreference {
  user_id: string;
  marketing_email_opt_in: boolean;
  marketing_consent_updated_at: string;
  source: ConsentSource;
  created_at: string;
}

/**
 * Matches public.user_goals. `goal_type_slug`, when present, refers to a
 * slug in GOAL_TYPES (goals.ts) — validated at the app layer, not a DB
 * foreign key, since goal types are code-owned configuration, not a table.
 * A user may have several rows with status='active'; at most one has
 * is_focus=true (enforced by a partial unique index).
 */
export interface UserGoal {
  id: string;
  user_id: string;
  goal_type_slug: string | null;
  custom_label: string | null;
  status: GoalStatus;
  current_stage: GoalStage;
  is_focus: boolean;
  started_at: string;
  updated_at: string;
}

/** Matches public.user_obstacles. `tag_slug` refers to OBSTACLE_TAGS. */
export interface UserObstacle {
  id: string;
  user_goal_id: string;
  user_id: string;
  tag_slug: string | null;
  note: string | null;
  status: ObstacleStatus;
  created_at: string;
  resolved_at: string | null;
}

/**
 * Matches public.user_intents. Append-only — a changed intent is a new
 * row, never an update to an old one. `intent_slug` refers to INTENT_TYPES.
 * "Current" intent is whichever row has the highest `seq` — a monotonic
 * identity column, not `set_at`, since two inserts can share a timestamp at
 * timestamptz precision and `seq` is the only tiebreaker guaranteed unique
 * and ordered.
 */
export interface UserIntent {
  id: string;
  seq: number;
  user_id: string;
  user_goal_id: string | null;
  intent_slug: string | null;
  custom_text: string | null;
  set_at: string;
}

/**
 * Matches public.user_memory. For scalar categories (see
 * SCALAR_MEMORY_CATEGORIES in goals.ts) `key` equals `category`; for
 * multi-value categories `key` is the specific item (e.g. a skill name).
 * Everything here is private — there is no visibility field yet; public or
 * matching visibility for individual fields is an explicit later-phase
 * decision, not implemented in this schema.
 */
export interface UserMemoryEntry {
  id: string;
  user_id: string;
  category: MemoryCategory;
  key: string;
  value: string;
  source: MemorySource;
  created_at: string;
  updated_at: string;
}

/**
 * Matches public.consent_events. Append-only, one row per consent decision
 * — mirrors legal_consent_events' immutability posture, generalised to a
 * `consent_type` so future optional consents don't need their own table.
 * "Current" state = the row with the highest `seq` for a given
 * (user_id, consent_type) — see UserIntent's comment on why `seq`, not
 * `created_at`, is the deterministic tiebreaker.
 */
export interface ConsentEvent {
  id: string;
  seq: number;
  user_id: string;
  consent_type: ConsentType;
  granted: boolean;
  version: string | null;
  source: ConsentSource;
  created_at: string;
}

/**
 * Matches get_blocked_accounts()'s return shape, not a public.blocks row
 * directly — that table has no client-facing shape of its own (only the
 * blocker's own rows are ever readable, and only through this RPC).
 */
export interface BlockedAccount {
  id: string;
  username: string;
  display_name: string | null;
  avatar_path: string | null;
  blocked_at: string;
}
