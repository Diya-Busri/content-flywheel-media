/**
 * Structured post purposes (Phase 7, Task 7.1).
 *
 * One small taxonomy shared by both `posts` and `progress_updates` — the
 * two content kinds a user directly authors — not a broader
 * `ContentPurpose` abstraction covering every `feed_items` kind.
 * Recommendation/Opportunity/Help Request already have their own distinct
 * structure (title+reason, title+description+goal_category) and don't
 * need a purpose tag. This file is shared-config only, per Task 7.1's own
 * scope: no RPC, no migration, no UI. Task 7.2 wires `PostPurpose` into
 * `create_post`/`create_progress_update`'s validation; Task 7.3 surfaces
 * it in feed display.
 *
 * Deliberately small for Year 1 — no `other` catch-all, no aliases, no
 * per-purpose descriptions/icons/colours, no ranking, no admin editing,
 * no localisation. Slugs are stable and meant to stay that way: the
 * taxonomy is extendable later by adding entries, never by renaming or
 * removing an existing slug. `idea` is required now, not decorative —
 * Phase 10 (Worldwide Idea Polls) reuses it more fully.
 *
 * Meanings, for context (not stored as data — see the comment above on
 * why no `description` field exists on each entry):
 * - `idea` — proposing or validating an idea.
 * - `update` — sharing general progress or a status update.
 * - `milestone` — recording a meaningful achievement.
 * - `question` — asking the community for answers, advice, or feedback.
 * - `showcase` — presenting something completed or ready to demonstrate.
 */

export const POST_PURPOSES = [
  { slug: "idea", label: "Idea" },
  { slug: "update", label: "Update" },
  { slug: "milestone", label: "Milestone" },
  { slug: "question", label: "Question" },
  { slug: "showcase", label: "Showcase" },
] as const;

/**
 * Derived from POST_PURPOSES' own slugs, never independently declared —
 * POST_PURPOSES is the single canonical source; this type and
 * POST_PURPOSE_SLUGS below are both mechanically computed from it, so
 * there is nothing else to keep in sync by hand.
 */
export type PostPurpose = (typeof POST_PURPOSES)[number]["slug"];

/**
 * Every valid PostPurpose slug, derived (not a second hand-written list)
 * — for later tasks' validation use (Task 7.2). Widened to a plain
 * readonly array rather than a literal tuple: Task 7.1 has no validation
 * schema of its own to satisfy, and whichever exact shape a later Zod
 * schema needs (e.g. a literal tuple for z.enum()) is that task's own
 * concern to construct when it exists.
 */
export const POST_PURPOSE_SLUGS: readonly PostPurpose[] = POST_PURPOSES.map((purpose) => purpose.slug);
