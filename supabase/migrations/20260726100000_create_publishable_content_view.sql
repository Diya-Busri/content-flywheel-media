-- Zolop: Phase 11, Task 11.1 — narrow allow-list of "publishable" content
--
-- A single view, publishable_content — the canonical, system-level
-- definition of what's currently eligible for Content Flywheel export.
-- Deliberately NOT scoped to auth.uid() (a self-scoped "my own eligible
-- content" query was considered and rejected): the natural consumers are
-- Task 11.2's sync/log reconciliation and Task 11.3's export job, both of
-- which need to see eligibility across every author at once, not one
-- authenticated session's own slice. Self-scoping would have pre-shaped
-- this definition around one particular consumer (an end-user self-check)
-- that doesn't exist yet, rather than staying the neutral foundation
-- every future consumer builds on — the same "reused domain never knows
-- about its consumer" direction already established in Phase 10 (Task
-- 10.5), applied here to a query definition rather than a hook.
--
-- security_invoker = true is stated explicitly, not left to whatever the
-- default happens to be — matching this codebase's own precedent
-- (get_video_feed's own explicit "security invoker" declaration) of
-- naming a security posture in the migration even when it matches the
-- default. This view's entire justification for adding no new privilege
-- rests on it genuinely evaluating feed_items/posts/polls' own RLS as
-- whichever role queries it, never running with the view-creator's own
-- permissions.
--
-- Two architectural decisions, resolved after explicit comparison, not
-- assumed:
--
-- 1. Poll publishability: only published, CLOSED polls (pl.closed_at is
--    not null). Task 10.7's own closed_at column exists specifically to
--    distinguish "final" from "still collecting" state, and Task 10.8's
--    own analytics were named "honest validation" specifically for a
--    trustworthy, not-yet-biased signal. A one-directional, never-
--    retracted export (11.3) is the least forgiving possible consumer of
--    a number that might still move — exporting only after closure is
--    the one choice consistent with both precedents. An open poll a
--    caller never bothers to close is permanently ineligible; that's an
--    accepted, deliberate cost, not an oversight — the fix for "not
--    enough content is eligible" is a product decision about encouraging
--    closure, not lowering this bar.
--
-- 2. Privacy boundary: only visibility = 'discoverable' content, from
--    either arm. 'network' (followers-only) content stays excluded
--    regardless of the Content Flywheel opt-in (Task 11.4) — a coarse,
--    feature-level toggle should not be read as silently overriding a
--    specific, per-item visibility choice the author already made, with
--    permanent, unrecoverable consequences once content leaves Zolop
--    entirely (one-directional export, per 11.3's own bullet). Only
--    content the author has already signalled acceptable to a wider-
--    than-followers, relevance-matched in-app audience (feed_items_is_
--    visible_to's own discoverable branch) is eligible to go wider
--    still, externally. This also keeps this feature consistent with
--    the blocking-is-respected-everywhere principle established across
--    Tasks 9.5/9.7 — 'network'-only content bypassing that the moment it
--    leaves the app would have been a real departure from it.
--
-- Selects the full shared eligibility envelope (id, kind, author_id,
-- status, visibility, created_at) from feed_items, not just identifiers
-- — every row's status/visibility values are already known from this
-- view's own filter (always 'published'/'discoverable'), but including
-- them makes the view self-describing and lets Tasks 11.2/11.3 read
-- common eligibility metadata directly, without a redundant join back to
-- feed_items for fields this view already filtered on.
--
-- No new column on feed_items/posts/polls (every condition needed
-- already exists on those tables). No RPC (this view is the entire
-- deliverable; a function would invent a call signature for a consumer
-- that doesn't exist yet). No feature flag (content_flywheel_v1 gates
-- user-facing reachability — nothing reachable exists yet to gate, the
-- same posture every schema-only Phase 10 task took before its own UI
-- task shipped). No grant to any role, including service_role (see the
-- revoke statement's own comment below) — how Task 11.3's export job
-- should actually reach this view, directly or through a narrower
-- controlled interface, is explicitly deferred to that task's own
-- planning, not decided here. No client changes, no background job —
-- nothing reads this view yet.

create view public.publishable_content
with (security_invoker = true)
as
  select fi.id, fi.kind, fi.author_id, fi.status, fi.visibility, fi.created_at
  from public.feed_items fi
  join public.posts p on p.id = fi.id
  where p.purpose = 'idea'
    and fi.status = 'published'
    and fi.visibility = 'discoverable'

  union all

  select fi.id, fi.kind, fi.author_id, fi.status, fi.visibility, fi.created_at
  from public.feed_items fi
  join public.polls pl on pl.id = fi.id
  where pl.closed_at is not null
    and fi.status = 'published'
    and fi.visibility = 'discoverable';

-- service_role is also auto-granted access to new objects independent of
-- any explicit grant — confirmed live during this task's own
-- verification (has_table_privilege('service_role', ...) returned true
-- with no grant statement anywhere in this migration), the same class of
-- gotcha already established for anon (functions, Task 9.5) and anon +
-- authenticated (tables, Task 10.1), now reconfirmed for service_role on
-- views. Revoked explicitly for the same reason: leaving it unrevoked
-- would mean unrestricted service_role access already exists by default,
-- which is exactly the access-mechanism pre-approval this task was told
-- not to grant — Task 11.3 must make that decision deliberately, not
-- inherit it by omission.
revoke all on public.publishable_content from public, anon, authenticated, service_role;

comment on view public.publishable_content is
  'Task 11.1 — the canonical, system-level allow-list of content
   currently eligible for Content Flywheel export: posts tagged
   purpose = ''idea'' (Task 7.2) and closed polls (Task 10.7''s
   closed_at), both restricted to visibility = ''discoverable''.
   security_invoker = true — respects feed_items/posts/polls'' own RLS
   for whichever role queries it, no elevation. Revoked from public, anon,
   authenticated, and service_role (the last confirmed live to be
   auto-granted by default, the same gotcha already known for anon/
   authenticated elsewhere) — the access mechanism for Task 11.3''s export
   job is deliberately undecided here. Carries no opt-in (Task 11.4) or
   sync-state (Task 11.2) awareness — purely a content-eligibility
   predicate.';
