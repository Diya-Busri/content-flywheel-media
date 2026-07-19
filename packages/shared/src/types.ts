/**
 * Minimal cross-app domain types. Deliberately small — this grows as real
 * backend complexity (auth, posts, social graph) actually gets built, not
 * ahead of it. See the production architecture audit for the full proposed
 * schema this will eventually track.
 */

import type { ConsentType } from "./consent";
import type { GoalStage, GoalStatus, MemoryCategory, MemorySource, ObstacleStatus } from "./goals";

export type PostFormat = "video" | "photo" | "carousel" | "text";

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

export interface Post {
  id: string;
  authorId: string;
  format: PostFormat;
  caption: string;
  createdAt: string;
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
