/**
 * app_events event-type registry (Phase 12, Task 12.1/12.2).
 *
 * Same closed-taxonomy convention as post-purposes.ts/consent.ts: a
 * small, explicit list kept in sync by hand with app_events' own check
 * constraint (see that migration's comment), not a free-form text
 * column. Extending the registry later is a small migration plus a new
 * entry here — never a schema redesign, per app_events' own design goal
 * of not needing to be redesigned in later phases (Task 14.6's
 * impression/click events are exactly this kind of later extension).
 *
 * Deliberately minimal for Phase 12: the only event that phase's own UI
 * emits is 'weekly_review_viewed' (Task 12.5, recorded once per screen
 * open). No speculative event types are reserved ahead of a task that
 * actually needs them — the same "add entries, don't anticipate them"
 * posture POST_PURPOSES already established.
 *
 * Phase 14 (Task 14.6) adds 'offer_impression'/'offer_click', matching
 * app_events' own check constraint extension (20260730120000) — recorded
 * by OfferCard, read back only in aggregate by get_offer_analytics.
 */

export const APP_EVENT_TYPES = ["weekly_review_viewed", "offer_impression", "offer_click"] as const;

export type AppEventType = (typeof APP_EVENT_TYPES)[number];
