-- Zolop: Phase 12, Task 12.2 — app_events
--
-- The general-purpose client-event log named in the Year 1 architecture
-- audit's own Phase 14.6 ("impression/click logging via Phase 12's
-- app_events") — genuinely new, not an extension of progress_events.
-- progress_events' own migration comment frames itself narrowly
-- ("internal instrumentation, not a user-facing activity feed", trigger-
-- authored only, one fixed event_type) — this table is the opposite
-- shape on purpose: many event types, growing over time, client-
-- authored via record_app_event (20260728110000), never a direct table
-- grant.
--
-- Append-only: no update or delete policy, matching every log-like table
-- in this schema (progress_events, consent_events, notifications).
-- History here is never mutated, only ever appended to.
--
-- event_type is a closed check-constraint enum against APP_EVENT_TYPES
-- (packages/shared/src/app-events.ts) — the same house convention every
-- other taxonomy-like discriminator in this schema already uses
-- (post_purposes, consent_types, poll response, report reason).
-- Deliberately not free-form text: adding a new event type is a small
-- migration extending this constraint, exactly like consent_events' own
-- extension pattern (reaffirmed as recently as Task 11.3), not a schema
-- redesign.
--
-- feed_item_id is a real, nullable column (not folded into metadata) —
-- most event types will reference a specific piece of content, and a
-- real FK gets indexing and referential integrity a jsonb field can't.
-- metadata jsonb holds whatever a given event_type needs beyond that —
-- deliberately not fixed relational columns per event type, since this
-- table has to support event shapes that don't exist yet (Task 14.6's).
--
-- No uniqueness constraint, and this is a deliberate category difference
-- from poll_responses/community_members elsewhere in this schema: those
-- are state tables where "existence of the row is the fact itself" and
-- duplicates are actively prevented. app_events is a log — it represents
-- "this happened," and the same event_type legitimately recurs (e.g. a
-- user opening the weekly-review screen many times is many real events).
-- Duplicate events are intentionally allowed, not a gap to close later.
--
-- created_at is server-assigned (default now()) — never client-supplied,
-- same "don't trust the client with time" reasoning already applied to
-- get_weekly_review's own period bounds (20260728120000). seq (identity
-- column) is the deterministic ordering tiebreaker, matching progress_
-- events'/consent_events' own established reasoning: two events can
-- share a created_at value at timestamptz precision.

create table public.app_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  event_type text not null check (event_type in ('weekly_review_viewed')),
  feed_item_id uuid references public.feed_items (id) on delete cascade,
  metadata jsonb,
  seq bigint generated always as identity,
  created_at timestamptz not null default now()
);

comment on table public.app_events is
  'Task 12.2 — append-only, general-purpose client-event log. event_type
   is a closed registry (APP_EVENT_TYPES), extended by future migrations
   as new event types are needed (e.g. Task 14.6''s impressions/clicks).
   feed_item_id is nullable; metadata jsonb holds event-type-specific
   detail. No uniqueness constraint — duplicate events are intentional.
   No table-level grant to any client role; the sole write path is
   record_app_event() (20260728110000). Read access is granted directly
   below (self-scoped SELECT), unlike content_flywheel_credentials''
   zero-grant posture, because reading one''s own event history has no
   analogous confidentiality concern.';

create index app_events_user_seq_idx on public.app_events (user_id, seq desc);

alter table public.app_events enable row level security;

create policy "Users can read their own app events"
on public.app_events
for select
to authenticated
using (auth.uid() = user_id);

-- No insert/update/delete policy for any client role — every write goes
-- through record_app_event(), a security definer function with no table
-- grant of its own, matching check_and_increment_ai_guidance_usage's
-- established "grant nothing directly, wrap the sole legitimate mutation
-- in a security definer function" posture. anon/public/service_role are
-- also auto-granted access to new tables independent of any explicit
-- grant statement — confirmed live repeatedly since Task 10.1 — revoked
-- here for the same reason every prior task in this schema revokes it.
revoke all on public.app_events from public, anon, authenticated, service_role;
grant select on public.app_events to authenticated;
