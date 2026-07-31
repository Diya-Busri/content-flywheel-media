/**
 * Minimal cross-app domain types. Deliberately small — this grows as real
 * backend complexity (auth, posts, social graph) actually gets built, not
 * ahead of it.
 */

import type { AccountMode } from "./account-modes";
import type { ActionPlanStatus } from "./action-plans";
import type { AppEventType } from "./app-events";
import type { ConsentType } from "./consent";
import type { PostFormat, PostStatus, MediaType, FollowStatus, FeedItemStatus, FeedItemVisibility } from "./feed";
import type { GoalCategory, GoalStage, GoalStatus, MemoryCategory, MemorySource, ObstacleStatus } from "./goals";
import type { PollResponseType } from "./poll-responses";
import type { PostPurpose } from "./post-purposes";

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
  banner_path: string | null;
  /** Task 2.5 — schema/plumbing only; activated by Task 8.3's mode-gated
   * upload UI, once account_mode (below) makes a profile eligible. */
  brand_logo_path: string | null;
  /** Task 8.1 — additive, NOT NULL DEFAULT 'personal' on profiles. Task
   * 8.4 extended profiles_public/get_profile_by_username to return it,
   * so it now lives on Profile (not just OwnProfile) — every profile
   * reader, not only the owner's own, can see any account's mode. */
  account_mode: AccountMode;
}

/** One row from public.profile_links, as returned inside
 * get_profile_by_username's `links` jsonb array — never independently
 * queryable for anyone but the owner (see that table's RLS). */
export interface ProfileLink {
  id: string;
  url: string;
  label: string | null;
  position: number;
}

/**
 * get_profile_by_username's exact return shape — Profile plus the
 * block-aware `links` array. Kept separate from Profile/OwnProfile rather
 * than adding `links` to either, since profiles_public (what Profile
 * matches) has no such column — links only exist on this RPC's computed
 * shape, via a LEFT JOIN LATERAL over profile_links.
 */
export interface ProfileWithLinks extends Profile {
  links: ProfileLink[];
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
  /** Optional structured purpose tag (Phase 7, Task 7.2), now returned by
   * get_opportunity_feed/get_profile_feed/search_feed_items (Task 7.3).
   * See post-purposes.ts. */
  purpose: PostPurpose | null;
  /** Optional community scoping (Phase 9, Task 9.4) — non-null only when
   * kind='post' (a database constraint, not merely convention). Not yet
   * returned by any feed RPC's payload; that's a later task, once
   * feed_items_is_visible_to (Task 9.5) actually needs feed output to
   * reflect community context. */
  community_id: string | null;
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
 * Matches public.communities (Phase 9, Task 9.1) — schema/plumbing only,
 * currently unreachable: no client insert path exists until Task 9.3's
 * create RPC ships, so no row can exist yet. `owner_id` is the canonical
 * current owner, a distinct responsibility from community_members (Task
 * 9.2), which will separately record membership and roles.
 */
export interface Community {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  owner_id: string;
  created_at: string;
  updated_at: string;
}

/** How often a challenge participant is meant to log. */
export type ChallengeCadence = "daily" | "weekly";

/** Matches public.challenges — a community's time-boxed group challenge. */
export interface Challenge {
  id: string;
  community_id: string;
  creator_id: string;
  title: string;
  description: string | null;
  cadence: ChallengeCadence;
  starts_on: string;
  ends_on: string;
  created_at: string;
}

/**
 * Return shape of get_community_challenges — a challenge plus its participant
 * count and whether the caller has joined (the two fields a list needs beyond
 * the row itself).
 */
export interface CommunityChallenge {
  id: string;
  title: string;
  description: string | null;
  cadence: ChallengeCadence;
  starts_on: string;
  ends_on: string;
  creator_id: string;
  participant_count: number;
  joined: boolean;
}

/**
 * The only two roles in Version 1's community model — no moderators, no
 * further granularity. Not the fuller {slug,label}[] domain-config shape
 * ACCOUNT_MODES/POST_PURPOSES use, since role is never client-supplied
 * input (Task 9.3's RPCs assign it server-side) and nothing yet needs a
 * canonical display label for it.
 */
export type CommunityRole = "owner" | "member";

/**
 * Matches public.community_members (Phase 9, Task 9.2) — schema/plumbing
 * only, currently unreachable: no client write path exists until Task
 * 9.3's create/join/leave RPCs ship. Composite-keyed (community_id,
 * user_id), same shape as Follow — existence of a row is the membership
 * itself, there is no separate boolean.
 */
export interface CommunityMember {
  community_id: string;
  user_id: string;
  role: CommunityRole;
  joined_at: string;
}

/**
 * Matches public.poll_responses (Phase 10, Task 10.2) — schema/plumbing
 * only, currently unreachable: no client write path exists until a
 * future task's response-recording RPC ships (deliberately deferred, see
 * that migration's own comment). Composite-keyed (poll_id, user_id), same
 * shape as CommunityMember — existence of a row is the response itself.
 * feedback_text is populated only when response is 'feedback' (enforced
 * by the table's own check constraint, not just convention).
 */
export interface PollResponse {
  poll_id: string;
  user_id: string;
  response: PollResponseType;
  feedback_text: string | null;
  created_at: string;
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
  /** Optional structured purpose tag (Phase 7, Task 7.2), now returned by
   * get_opportunity_feed/get_profile_feed/search_feed_items (Task 7.3).
   * See post-purposes.ts. */
  purpose: PostPurpose | null;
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
 * A poll's optional media, ordered by position — structurally identical
 * to FeedPostMedia (poll_media mirrors post_media's columns exactly, Task
 * 10.3), the same relationship FeedProgressUpdateMedia already has.
 */
export type FeedPollMedia = FeedPostMedia;

/**
 * A poll as returned by get_opportunity_feed/get_profile_feed/
 * search_feed_items (Task 10.4), now including closed_at (Task 10.7). No
 * like_count/bookmarked — a poll has never been wired into
 * feed_item_bookmarks (deliberately excluded, Task 10.4's own
 * "content-oriented only" scope, not reopened by Task 10.9), and its own
 * response buttons are its engagement mechanism, not a like. `closed_at`
 * is null while the poll is still accepting responses.
 */
export interface FeedPoll {
  id: string;
  author_id: string;
  author: Pick<Profile, "id" | "username" | "display_name" | "avatar_path" | "is_private">;
  question: string;
  closed_at: string | null;
  comment_count: number;
  media: FeedPollMedia[];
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
 * An offer as returned by get_opportunity_feed or get_profile_feed.
 * Phase 14 — internally listed only (no link_url, unlike FeedOpportunity/
 * FeedHelpRequest), and immutable once created (no edit path this phase,
 * see set_offer_status' own comment on being the sole permitted
 * post-creation mutation). No comment_count: comments were never part of
 * Phase 14's approved scope, a deliberate omission rather than an
 * oversight — see the offer arm's own migration comment
 * (20260730150000). `bookmarked` was a real omission in that same
 * migration, fixed in 20260730180000/20260730190000.
 *
 * `status` is optional because the two source RPCs differ: get_
 * opportunity_feed's offer arm only ever returns active offers (archived
 * ones are excluded at the candidate level) and never includes this key
 * in its payload at all, so its absence there means "active" by
 * construction. get_profile_feed's offer arm (20260730190000) returns
 * both active and archived offers — mirroring close_poll's own
 * precedent that a lifecycle change doesn't remove an item from its
 * author's profile history — and always includes this key, since that's
 * the only source that needs to distinguish the two for the archive/
 * restore control.
 */
export interface FeedOffer {
  id: string;
  author_id: string;
  author: Pick<Profile, "id" | "username" | "display_name" | "avatar_path" | "is_private">;
  title: string;
  description: string;
  status?: "active" | "archived";
  bookmarked: boolean;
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
  | (FeedItemBase & { kind: "help_request"; help_request: FeedHelpRequest })
  | (FeedItemBase & { kind: "poll"; poll: FeedPoll })
  | (FeedItemBase & { kind: "offer"; offer: FeedOffer });

/**
 * Return shape of get_offer_analytics — author-only, all-time-to-date
 * aggregate counts. No stored ctr: the approved architecture computes
 * click-through rate client-side from clicks/impressions rather than
 * storing a derived metric that would need its own versioning.
 */
export interface OfferAnalytics {
  period_start: string;
  period_end: string;
  impressions: number;
  clicks: number;
  saved_count: number;
  hidden_count: number;
}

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
 * Matches public.action_plans. At most one `active` row per
 * `user_goal_id` (a database constraint, not just a convention).
 * `generated_for_stage` records which `current_stage` the goal was at
 * when this plan was made, so staleness
 * (`user_goals.current_stage !== generated_for_stage`) can be detected
 * without this type needing to encode that comparison itself.
 * `template_version` (Task 6.2) is the separate staleness signal for when
 * the deterministic catalogue's *content* changes even though the goal's
 * stage hasn't — see action-plans.ts's ACTION_PLAN_TEMPLATE_VERSION.
 * Writes to this table are RPC-only (generate_action_plan,
 * set_action_plan_item_completion) as of Task 6.2 — direct
 * insert/update/delete are revoked for `authenticated`; only `select`
 * remains a direct grant.
 */
export interface ActionPlan {
  id: string;
  user_goal_id: string;
  user_id: string;
  status: ActionPlanStatus;
  generated_for_stage: GoalStage;
  template_version: number;
  generated_at: string;
  updated_at: string;
}

/**
 * Matches public.action_plan_items. `step_slug` refers to
 * action-plans.ts's ACTION_PLAN_TEMPLATES, mirrored server-side by
 * action_plan_template_for_stage (an internal SQL helper, not a callable
 * RPC) — nullable in case a future non-catalogue item type is ever added,
 * but every item generated by Task 6.2's generate_action_plan always sets
 * it. `title` is always required regardless, so every item is
 * displayable. `position` is 1-based and unique within a plan, but
 * contiguous numbering is not enforced (matches create_post's own
 * position-validation posture for post_media). Same RPC-only write
 * posture as ActionPlan above.
 */
export interface ActionPlanItem {
  id: string;
  action_plan_id: string;
  user_id: string;
  position: number;
  step_slug: string | null;
  title: string;
  description: string | null;
  is_complete: boolean;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * The row shape returned by both generate_action_plan() (Task 6.2) and
 * get_action_plan() (Task 6.3) — a subset of ActionPlan's own fields (no
 * user_id/user_goal_id, both implicit in the call's own p_user_goal_id
 * argument) plus the plan's items inline, matching
 * get_current_direction()'s (Task 5.1) precedent of a typed top-level
 * contract with a nested JSON array rather than a separate round-trip.
 * Named for the shape, not either individual RPC, since it's shared by
 * both.
 */
export interface ActionPlanSnapshot {
  plan_id: string;
  status: ActionPlanStatus;
  generated_for_stage: GoalStage;
  template_version: number;
  generated_at: string;
  items: Pick<ActionPlanItem, "id" | "position" | "step_slug" | "title" | "description" | "is_complete" | "completed_at">[];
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
 * The shape returned by get_current_direction() (Task 5.1) — the caller's
 * own focus goal, that goal's open obstacles, latest intent, and full
 * memory, synthesized server-side as one transactionally consistent
 * snapshot. Each nested object is a Pick of the matching full row type
 * above rather than a hand-duplicated shape, since the RPC's payload is
 * deliberately a subset of each table's columns (e.g. no user_id/is_focus
 * on focus_goal — both are implicit in "the" focus goal already being
 * this response's subject). schema_version is a literal constant from the
 * RPC, not derived from any table — bump it there (and here) together if
 * this payload's shape ever needs to change in a way existing consumers
 * must distinguish.
 */
export interface CurrentDirection {
  schema_version: number;
  focus_goal: Pick<
    UserGoal,
    "id" | "goal_type_slug" | "custom_label" | "status" | "current_stage" | "started_at" | "updated_at"
  > | null;
  open_obstacles: Pick<UserObstacle, "id" | "tag_slug" | "note" | "created_at">[];
  current_intent: Pick<UserIntent, "id" | "intent_slug" | "custom_text" | "set_at"> | null;
  memory: Pick<UserMemoryEntry, "category" | "key" | "value" | "source">[];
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
 * Matches app_events (Phase 12, Task 12.2). Append-only, event_type
 * closed against APP_EVENT_TYPES (app-events.ts). feed_item_id and
 * metadata are both optional — most event types will use one or the
 * other, few will need both.
 */
export interface AppEvent {
  id: string;
  seq: number;
  user_id: string;
  event_type: AppEventType;
  feed_item_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

/** One item within a weekly review's completed_items/outstanding_items. */
export interface WeeklyReviewActionItem {
  id: string;
  title: string;
  position?: number;
  completed_at?: string;
}

/** get_weekly_review()'s review.suggested_next_action — null when there is no active plan or nothing left incomplete. */
export interface WeeklyReviewSuggestedAction {
  id: string;
  title: string;
  description: string | null;
}

export interface WeeklyReviewPollParticipation {
  responded_count: number;
  responses: Array<{
    poll_id: string;
    question: string;
    response: string;
    responded_at: string;
  }>;
}

export interface WeeklyReviewCommunityParticipation {
  communities_joined_count: number;
}

export interface WeeklyReviewProgressSummary {
  progress_updates_count: number;
}

/**
 * The review jsonb document itself — Task 12.3's own approved contract.
 * Deliberately one nested object, not independent top-level RPC fields,
 * so a future phase can add a new section (or a new key within an
 * existing one) without a get_weekly_review() signature change.
 */
export interface WeeklyReviewSections {
  completed_items: WeeklyReviewActionItem[];
  outstanding_items: WeeklyReviewActionItem[];
  suggested_next_action: WeeklyReviewSuggestedAction | null;
  poll_participation: WeeklyReviewPollParticipation;
  community_participation: WeeklyReviewCommunityParticipation;
  progress_summary: WeeklyReviewProgressSummary;
}

/** get_weekly_review()'s full return row. period_start/period_end stay relational; everything else is inside review. */
export interface WeeklyReview {
  period_start: string;
  period_end: string;
  review: WeeklyReviewSections;
}

/**
 * One trailing-7-day bucket of the caller's own progress activity, as
 * returned by get_progress_activity (Momentum, Option B). bucket_start/
 * bucket_end are the half-open [start, end) window; update_count is how
 * many progress updates the caller created in it. Rows are ordered
 * oldest-first, and the most-recent bucket's count matches the "this week"
 * number in WeeklyReviewProgressSummary (same progress_events source).
 */
export interface ProgressActivityWeek {
  bucket_start: string;
  bucket_end: string;
  update_count: number;
}

/**
 * Matches search_communities()'s return row (Phase 13, Task 13.2). A
 * separate result type from FeedItem — communities have no feed_items
 * row and are returned by their own RPC, not folded into search_
 * feed_items' existing kind-discriminated union. member_count is public;
 * is_member is computed for the calling client only.
 */
export interface CommunitySearchResult {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  member_count: number;
  is_member: boolean;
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
