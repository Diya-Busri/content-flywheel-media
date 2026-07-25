-- Zolop: Phase 11, Task 11.2 — new sync/log table
--
-- One table, content_flywheel_sync: the durable lifecycle record for each
-- publishable item's export status. Every design point here was reached
-- through explicit comparison, not assumed — recorded below so the
-- reasoning survives independent of this conversation.
--
-- One row per feed item, not per attempt (approved model). feed_item_id
-- is therefore the primary key itself, not a separate id with a
-- non-unique reference — there is exactly one lifecycle per item, and a
-- second "attempt" against an already-represented item is structurally
-- an update to the same row, never a new insert. This makes idempotency
-- schema-enforced rather than a query the caller has to get right every
-- time: the primary key itself makes a duplicate lifecycle row
-- impossible, the same "existence of row is the fact itself" pattern
-- already used by poll_responses/community_members. References
-- feed_items(id), not publishable_content(id) — Postgres foreign keys
-- cannot target a view.
--
-- A narrow status model (pending/in_progress/succeeded/failed), not a
-- completion-only record. A completion-only design (a row exists only on
-- success) was considered and rejected: for a one-directional,
-- non-retractable export, the failure mode that matters most is a crash
-- between "sent to the destination" and "recorded as sent" — a
-- completion-only table has no way to represent that ambiguous state at
-- all, and a plain failure would be indistinguishable from "never
-- attempted." The status model makes a stuck or failed attempt visible
-- and queryable instead of silently absent.
--
-- created_at plus one generic, workflow-agnostic lifecycle timestamp
-- (updated_at) — not created_at alone. A status model that can represent
-- "in_progress" but not how long it has been in that state only half
-- delivers on the reason that state exists: crash detection needs
-- duration, not just the state name. updated_at is deliberately generic,
-- matching the existing convention profiles.updated_at/feed_items.
-- updated_at already use elsewhere in this schema — nothing here defines
-- which transitions touch it, whether every transition touches it, or
-- when it's expected to change. That, along with when a row is first
-- created, the claim/update workflow, the concurrency mechanism, and any
-- retry policy, is explicitly Task 11.3's responsibility, not decided
-- here. This migration only establishes that the lifecycle is capable of
-- representing these states and their timing — never how or when a
-- transition happens.
--
-- No error-detail/reason column: useful for debugging, not required for
-- the correctness guarantee the status model itself provides — a failed
-- row is safely retriable without knowing why it failed. Can be added
-- later as a pure extension if a real need appears.
--
-- No external-reference column (an id or URL from the destination): the
-- export destination remains unknown (deferred to Task 11.3's own
-- planning), so reserving a column to describe it now would be exactly
-- the kind of speculative schema Task 10.1 avoided when it shipped polls
-- without a lifecycle/status column ahead of Task 10.7's actual need.
--
-- No grant to any role, including service_role — confirmed live during
-- Task 11.1's own verification that service_role is auto-granted access
-- to new objects independent of any explicit grant statement, so this is
-- stated outright rather than assumed absent. RLS is enabled with zero
-- policies as a second, redundant layer (the same "belt and suspenders"
-- posture ai_guidance_usage already uses even with every grant also
-- revoked) — how Task 11.3's export job should actually reach this
-- table, directly or through a narrower controlled interface, remains
-- entirely its own decision, not pre-empted here.
--
-- No RPC, no feature flag, no client changes, no background job — this
-- table has no client-facing surface at all (backend-internal, the same
-- posture progress_events and ai_guidance_usage already have), and
-- nothing yet populates or transitions it.

create table public.content_flywheel_sync (
  feed_item_id uuid primary key references public.feed_items (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'succeeded', 'failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.content_flywheel_sync is
  'Task 11.2 — durable export-lifecycle record, one row per feed item
   (feed_item_id is the primary key itself; a duplicate lifecycle row is
   structurally impossible, not merely discouraged). status represents
   pending/in_progress/succeeded/failed; updated_at is a generic,
   workflow-agnostic lifecycle timestamp, deliberately not tied to any
   specific transition''s semantics. No error-detail or external-reference
   column (both deferred). No grant to any role, including service_role;
   RLS enabled with zero policies as a redundant default-deny layer. When
   a row is first created, when/how status or updated_at change, the
   claim/update workflow, concurrency handling, and retry policy are all
   Task 11.3''s responsibility — this table only establishes that the
   lifecycle is capable of representing these states and their timing.';

alter table public.content_flywheel_sync enable row level security;

-- service_role is also auto-granted access to new objects independent of
-- any explicit grant — reconfirmed during Task 11.1's own verification,
-- the same gotcha already known for anon (functions, Task 9.5) and
-- anon + authenticated (tables, Task 10.1). Revoked explicitly here for
-- the identical reason: leaving it unrevoked would mean unrestricted
-- service_role access already exists by default, pre-empting a decision
-- that belongs to Task 11.3's own planning.
revoke all on public.content_flywheel_sync from public, anon, authenticated, service_role;
