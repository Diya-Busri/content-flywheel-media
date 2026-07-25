-- Zolop: Phase 9, Task 9.1 — foundational communities model
--
-- Schema only, per Task 9.1's approved scope: no community_members (Task
-- 9.2), no create/join/leave RPCs (Task 9.3), no feed_items change (Task
-- 9.4/9.5), no notifications, no UI, no communities_v1 flag. This table
-- holds zero rows until Task 9.3 ships the create RPC — there is
-- deliberately no direct client INSERT path (see below), so nothing else
-- can write to it in the interim.
--
-- Ownership: owner_id is the canonical, directly-queryable current
-- owner — a distinct responsibility from community_members (Task 9.2),
-- which will separately record membership and roles. Both are written
-- atomically by the future create RPC (Task 9.3). Version 1 has no
-- ownership-transfer feature, so there is no window for the two
-- representations to diverge within this phase's scope; if transfer is
-- ever introduced later, both must continue to be updated atomically.
-- No created_by column — that would be a second, redundant provenance
-- concept alongside owner_id, not a real requirement of this phase.
--
-- No status column — editing, archival, and deletion are explicitly
-- outside Phase 9's approved lifecycle (create/join/leave/own/post).
-- Adding a status column now, with no code path that ever sets it to
-- anything but its default, would be exactly the speculative schema this
-- task was told to avoid.
create table public.communities (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null,
  description text,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Lowercase alphanumeric with single internal hyphens, 3-40 chars —
  -- deliberately stricter than profiles.username's format (which allows
  -- mixed case and dots, requiring a separate lower(username) unique
  -- index for case-insensitive matching). Slugs are normalized to
  -- lowercase before they ever reach this constraint, so a plain unique
  -- index on the raw column (below) is sufficient — no lower() index
  -- needed, unlike username.
  constraint communities_slug_format check (
    slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 40
  ),
  -- Modest length caps, matching every other free-text column in this
  -- schema (bio, display_name, report details, notification body) —
  -- baseline data hygiene for the fields this task already has, not new
  -- scope of its own.
  constraint communities_name_length check (char_length(name) between 1 and 100),
  constraint communities_description_length check (description is null or char_length(description) <= 500)
);

create unique index communities_slug_key on public.communities (slug);
create index communities_owner_id_idx on public.communities (owner_id);

alter table public.communities enable row level security;

-- Open communities (approved model): any authenticated user can read any
-- community's metadata — visibility of a community's own row is not
-- membership-gated. Its *posts* will be a separate, membership-gated
-- concern once Task 9.5 extends feed_items_is_visible_to; this policy
-- only covers the communities table itself.
create policy "Authenticated users can read communities" on public.communities
  for select
  to authenticated
  using (true);

-- No insert/update/delete policy of any kind — RLS enabled with zero
-- write policies denies all client writes by default, and no grant is
-- issued for those commands either (belt and suspenders, matching the
-- explicit "revoke ... from anon, public" discipline used everywhere
-- else in this schema). The future create RPC (Task 9.3) is the only
-- path that will ever write to this table; whether that RPC ends up
-- security invoker (needing its own narrow grant/policy at that time) or
-- security definer (bypassing the need for one) is that task's decision,
-- not pre-provisioned here.
revoke all on public.communities from public, anon, authenticated;
grant select on public.communities to authenticated;
