-- Zolop: Phase 10, Task 10.9 — respond_to_poll RPC
--
-- Closes the last remaining gap in the poll write path: Task 10.2
-- deliberately deferred a response-recording RPC ("Do not add response-
-- recording RPC in this task"), leaving poll_responses reachable only via
-- its own direct-table RLS. This RPC completes that deferred work, the
-- same way create_poll (Task 10.6) completed Task 10.1's own deferral.
--
-- SECURITY INVOKER, zero new grant on poll_responses — its existing
-- `grant select, insert to authenticated` (Task 10.2) already covers
-- everything this RPC's own insert needs. poll_responses' RLS (including
-- Task 10.7's closed-poll clause) remains the sole authority over which
-- rows can exist; nothing here widens or replaces it.
--
-- Chosen over a direct client insert after an explicit comparison: unlike
-- close_poll (which added zero behavioural value beyond RLS), this RPC's
-- retry/vote-change decision tree is genuine new behaviour a raw insert
-- cannot replicate — same response (and, for feedback, same text) as an
-- already-recorded one is a silent no-op; anything else already on
-- record is rejected with a specific message. Responses remain immutable
-- (Task 10.2's own locked design) — this never updates an existing row.
--
-- Two different justifications for the four validation checks in this
-- body, deliberately not the same reasoning applied uniformly:
--
-- 1. Response allow-list, feedback-text requirement, and feedback length
--    (all three already enforced by poll_responses' own CHECK
--    constraints — response's inline check and
--    poll_responses_feedback_text_consistency) are re-checked HERE, not
--    for a friendlier message, but because they must run before the
--    retry/vote-change comparison below to keep it correct. That
--    comparison runs entirely in application logic, before any INSERT,
--    so it never touches the DB's own constraints. Without this
--    pre-check, malformed input against an existing response would be
--    misclassified by the comparison as "you already responded
--    differently" — the wrong diagnosis for what is actually just
--    invalid input, not a genuine attempted vote change. This protects
--    the correctness of behaviour this RPC itself introduces; it is not
--    duplication for its own sake.
--
-- 2. The closed-poll pre-check is different: skipping it doesn't cause
--    any misdiagnosis (the RLS rejection is unfriendly but not
--    incorrect, and the vote-change message stays accurate regardless of
--    poll state). It exists purely as a UX improvement for the single
--    most likely real error path — a client showing stale "still open"
--    state after the poll's own author closes it moments earlier, an
--    ordinary race a real user can hit through entirely normal use,
--    unlike the other three checks which require a client bypassing
--    respondToPollSchema (packages/shared/src/validation.ts) to reach at
--    all.

create function public.respond_to_poll(
  p_poll_id uuid,
  p_response text,
  p_feedback_text text default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_existing_response text;
  v_existing_feedback_text text;
  v_closed_at timestamptz;
begin
  -- Retry/vote-change protection (justification 1 above) — duplicated by
  -- hand from POLL_RESPONSE_SLUGS (packages/shared/src/poll-responses.ts)
  -- and poll_responses' own check constraints, same posture as
  -- create_post's p_purpose allow-list.
  if p_response not in ('yes', 'maybe', 'no', 'feedback') then
    raise exception 'Unknown poll response.';
  end if;

  if p_response = 'feedback' then
    if p_feedback_text is null or char_length(trim(p_feedback_text)) < 1 or char_length(trim(p_feedback_text)) > 2200 then
      raise exception 'Feedback needs some text.';
    end if;
  elsif p_feedback_text is not null then
    raise exception 'feedback_text is only valid for a feedback response.';
  end if;

  -- UX improvement only (justification 2 above) — not a correctness gap,
  -- poll_responses' own INSERT policy (Task 10.7) already blocks this
  -- unconditionally regardless of whether this check runs.
  select closed_at into v_closed_at from public.polls where id = p_poll_id;
  if v_closed_at is not null then
    raise exception 'This poll is closed and no longer accepting responses.';
  end if;

  select response, feedback_text into v_existing_response, v_existing_feedback_text
  from public.poll_responses
  where poll_id = p_poll_id and user_id = auth.uid();

  if found then
    if v_existing_response = p_response
       and coalesce(v_existing_feedback_text, '') = coalesce(nullif(trim(coalesce(p_feedback_text, '')), ''), '')
    then
      return; -- idempotent retry: identical answer already recorded
    else
      raise exception 'You have already responded to this poll and cannot change your answer.';
    end if;
  end if;

  insert into public.poll_responses (poll_id, user_id, response, feedback_text)
  values (p_poll_id, auth.uid(), p_response, nullif(trim(coalesce(p_feedback_text, '')), ''));
end;
$$;

-- anon is auto-granted execute on any new function at creation time,
-- independent of any explicit grant — see Task 9.5/10.6/10.7/10.8's own
-- comments on this gotcha.
revoke execute on function public.respond_to_poll(uuid, text, text) from public;
revoke execute on function public.respond_to_poll(uuid, text, text) from anon;
grant execute on function public.respond_to_poll(uuid, text, text) to authenticated;

comment on function public.respond_to_poll is
  'Records the caller''s response to a poll (Task 10.9), completing the
   response-recording RPC Task 10.2 deliberately deferred. SECURITY
   INVOKER — no elevation, relies entirely on poll_responses'' own
   existing RLS/grants (Task 10.2) plus its closed-poll INSERT clause
   (Task 10.7). Idempotent on an exact repeat of an already-recorded
   response (including feedback text); raises for any other difference,
   since responses are immutable. See this migration''s header comment
   for why its four validation checks fall into two different
   justifications (protecting the retry/vote-change logic''s correctness
   vs. a deliberate UX-only improvement for the closed-poll case), rather
   than one uniform "duplicated for friendliness" rationale.';
