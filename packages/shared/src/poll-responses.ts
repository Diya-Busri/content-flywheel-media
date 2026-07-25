/**
 * Fixed poll response model (Phase 10, Task 10.2).
 *
 * One small, non-configurable taxonomy — every poll uses the same four
 * response values; there is no per-poll custom-options concept (the
 * roadmap's own "fixed-response poll model" framing, and Phase 9's own
 * §4C, which groups {yes, maybe, feedback} against {no} as if they were
 * always this same fixed set). Shared-config only, matching Task 10.1's
 * own posture: no RPC yet (deferred until responding is functionally
 * usable), no UI. `feedback` is the one response that carries free text —
 * see feedbackTextSchema below and poll_responses' own database check
 * constraint, which enforces the same rule the database can't trust the
 * client alone to uphold.
 *
 * Deliberately unrelated to PostPurpose's `idea` slug (post-purposes.ts),
 * despite that file's own comment anticipating Phase 10 would "reuse it
 * more fully" — nothing in the approved Phase 10 architecture links polls
 * to the post-purpose taxonomy, and this file introduces no such
 * connection. Flagging the mismatch here rather than silently resolving
 * it either way.
 */

export const POLL_RESPONSES = [
  { slug: "yes", label: "Yes" },
  { slug: "maybe", label: "Maybe" },
  { slug: "no", label: "No" },
  { slug: "feedback", label: "Feedback" },
] as const;

/**
 * Derived from POLL_RESPONSES' own slugs, never independently declared —
 * POLL_RESPONSES is the single canonical source.
 */
export type PollResponseType = (typeof POLL_RESPONSES)[number]["slug"];

/**
 * Every valid PollResponseType slug, derived (not a second hand-written
 * list) — for validation use once a creation/response RPC exists.
 * Widened to a plain readonly array, matching POST_PURPOSE_SLUGS' own
 * precedent, rather than a literal tuple.
 */
export const POLL_RESPONSE_SLUGS: readonly PollResponseType[] = POLL_RESPONSES.map((response) => response.slug);
