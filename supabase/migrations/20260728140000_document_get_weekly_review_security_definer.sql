-- Zolop: Phase 12 — hardening documentation only for get_weekly_review
--
-- No SQL behaviour, permission, or return-value change. This migration
-- contains exactly one statement: COMMENT ON FUNCTION, which only
-- updates the function's stored description — it does not redefine the
-- function body, does not touch grants/revokes, and cannot alter what
-- the function does or returns. The function's actual definition and
-- privileges are untouched, still exactly as set by 20260728130000.
--
-- Purpose: state the SECURITY DEFINER maintenance obligation explicitly
-- at the point of risk, matching the same caution already recorded on
-- get_profile_by_username when it was elevated for an analogous reason
-- — so a future editor sees the obligation directly, rather than having
-- to rediscover it the way this task's own verification had to.

comment on function public.get_weekly_review is
  'Task 12.3/12.4 — self-scoped weekly review. Returns one row:
   period_start/period_end (server-computed trailing 7-day window, never
   client-supplied) plus one review jsonb document holding
   completed_items, outstanding_items, suggested_next_action, poll_
   participation, community_participation, and progress_summary — the
   approved single-document contract, not independent top-level fields,
   so future sections can be added without a signature change.
   suggested_next_action lives entirely here; get_action_plan() is
   unmodified.

   SECURITY DEFINER — intentional, not incidental (20260728130000): the
   poll_participation join to polls must read a poll''s question
   regardless of the caller''s *current* visibility relationship with
   that poll''s author, since the caller''s own past response is their own
   fact, not the author''s to gate. This is a deliberate, narrow privilege
   elevation, not a default.

   Maintenance obligation, binding on every future edit to this
   function''s body: every query inside must remain explicitly
   constrained to the v_user_id captured from auth.uid() at entry — never
   a parameter, never an unfiltered read of another table. Before adding
   any future join or data source to this function, it must be reviewed
   specifically for privilege escalation: does this new query filter to
   v_user_id (or reach data only through a row that already does), the
   same way every existing query here does? If a future feature cannot
   satisfy that constraint, it must be implemented as a separate RPC,
   not by expanding this function''s own privileged scope. This function
   must never become a general reporting endpoint.';
