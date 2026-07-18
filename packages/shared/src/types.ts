/**
 * Minimal cross-app domain types. Deliberately small — this grows as real
 * backend complexity (auth, posts, social graph) actually gets built, not
 * ahead of it. See the production architecture audit for the full proposed
 * schema this will eventually track.
 */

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
