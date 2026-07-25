-- Zolop: Phase 13 — documentation only: get_opportunity_feed vs.
-- get_suggested_accounts relationship
--
-- No SQL behaviour, permission, or return-value change. This migration
-- contains exactly two statements, both COMMENT ON FUNCTION, which only
-- update each function's stored description — neither function body,
-- signature, nor grant is touched. Both functions' actual definitions
-- and privileges are untouched, exactly as set by their own prior
-- migrations (20260729100000 and 20260729120000).
--
-- Purpose: state explicitly, at the point a future maintainer would look,
-- whether these two functions are expected to change in lockstep or are
-- independent — the same "document the maintenance obligation at the
-- point of risk" reasoning already applied to get_weekly_review
-- (20260728140000).

comment on function public.get_opportunity_feed is
  'Task 13.1 — scoring extended with two additive terms: community
   relevance (+2, viewer is a member of the candidate''s community) and
   unanswered open poll (+1, candidate is a poll still open that the
   viewer has not responded to). Both are 0 by construction for any
   candidate/viewer pair neither applies to, preserving identical
   ordering to the pre-Phase-13 formula in that case. Tie-break chain
   (kind_rank, then rank_score/created_at/seq) unchanged. Same signature,
   same grants as before this migration.

   Relationship to get_suggested_accounts: the two deliberately share a
   weight-tier philosophy (goal 3, obstacle/intent/skill 2, location/
   language 1, community 2) so they read as one coherent relevance model
   to a maintainer — but they are not mechanically coupled and must not
   be merged into one shared scoring function. They score structurally
   different domains: this function scores content items directly
   against their own tags; get_suggested_accounts scores candidate
   profiles by whether their recent content matches, since a profile
   carries no tags of its own. They also serve different purposes (the
   main content feed vs. account discovery). A new relevance signal
   added here should prompt a deliberate review of whether the analogous
   signal belongs in get_suggested_accounts too — never an automatic,
   forced parallel edit.';

comment on function public.get_suggested_accounts is
  'Task 13.3 — relevance-scored account suggestions, superseding the
   unpersonalized client-side query feed-context.tsx currently runs.
   Mirrors get_opportunity_feed''s weight tiers (community +2, goal +3,
   obstacle/intent/skill +2 each, location/language +1 each), applied to
   whether the candidate has recently authored anything matching, not
   per-item. Excludes: the caller, already-followed (accepted or
   pending), blocked (either direction), and private accounts. Exactly
   one row per candidate by construction (every term is an EXISTS check,
   never a row-multiplying join). Tie-break: score desc, created_at desc,
   id asc.

   Relationship to get_opportunity_feed: intentionally sharing weight-
   tier philosophy, not mechanically coupled. The two are independent
   functions, each free to evolve on its own schedule — a new signal
   added to one should prompt a deliberate review of whether it belongs
   in the other too, not an automatic parallel edit, and they must never
   be merged into one shared scoring function: this function measures
   whether a candidate profile has any recently-authored content
   matching the viewer (an aggregated, per-author existence check), while
   get_opportunity_feed scores individual content items directly —
   structurally different domains serving different purposes (account
   discovery vs. the main content feed). This function also deliberately
   omits get_opportunity_feed''s follow-affinity and recency-decay terms:
   following is definitionally excluded by this function''s own candidate
   filter, and a candidate''s own content recency isn''t the same signal
   as an item''s own recency in a feed.';
