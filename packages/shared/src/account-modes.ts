/**
 * Account modes (Phase 8, Task 8.1).
 *
 * A small taxonomy distinguishing personal accounts from creator/business
 * accounts — shared config only, per Task 8.1's own scope: no migration
 * wiring beyond the raw `profiles.account_mode` column, no RPC exposure,
 * no UI. Task 8.4 registers `creator_business_modes_v1`, adds mode
 * selection UI, and extends `get_profile_by_username`/`profiles_public`
 * to expose it; Task 8.3 activates `brand_logo_path` conditionally on
 * mode. Until then this column and its type are inert.
 *
 * Deliberately small for Year 1 — no localisation, no colours, no icons,
 * no ranking, no admin editing. Slugs are stable and meant to stay that
 * way: the taxonomy is extendable later by adding entries, never by
 * renaming or removing an existing slug.
 */

export const ACCOUNT_MODES = [
  { slug: "personal", label: "Personal" },
  { slug: "creator", label: "Creator" },
  { slug: "business", label: "Business" },
] as const;

export type AccountMode = (typeof ACCOUNT_MODES)[number]["slug"];

export const ACCOUNT_MODE_SLUGS: readonly AccountMode[] = ACCOUNT_MODES.map((mode) => mode.slug);

/**
 * Task 8.2 — the mode-specific field policy, as its own canonical
 * predicate rather than `mode !== 'personal'` inlined independently in
 * edit-profile.tsx and both profile screens. `creator` and `business` are
 * functionally identical here and are expected to stay that way — the
 * only difference between them is the label the user picked, not
 * behaviour. Every other existing profile field (avatar, banner, display
 * name, bio, links, is_private) is available in all three modes
 * unchanged; this is the one field whose availability differs.
 *
 * Gates *availability* only — switching to 'personal' never clears
 * `brand_logo_path`, it only hides the controls/presentation that read
 * or write it (Task 8.3/8.4's concern). Switching back to 'creator' or
 * 'business' reveals whatever was already stored, unchanged. Deletion
 * remains an explicit user action only, same as avatar/banner removal.
 */
export function supportsBrandLogo(mode: AccountMode): boolean {
  return mode !== "personal";
}
