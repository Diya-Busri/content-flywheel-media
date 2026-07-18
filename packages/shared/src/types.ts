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
