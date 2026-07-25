-- Zolop: Phase 9, Task 9.2 — foundational community_members model
--
-- Schema only, per Task 9.2's approved scope: no create/join/leave RPC
-- (Task 9.3), no feed_items change, no mute column (Task 9.6), no
-- notifications, no UI, communities_v1 unregistered. This table holds
-- zero rows until Task 9.3 ships — there is deliberately no direct
-- client INSERT path (see below), matching communities' own posture
-- from Task 9.1.
--
-- Ownership consistency (a permanent Version 1 invariant, enforced by
-- Task 9.3's implementation, not by this migration): whenever a
-- community is created, communities.owner_id and this table's owner row
-- must be written in the same transaction — neither representation may
-- ever exist without the other. Task 9.3 must not treat this as
-- optional.
create table public.community_members (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (community_id, user_id),
  constraint community_members_role_check check (role in ('owner', 'member'))
);

-- At most one owner row per community — a partial unique index, not a
-- trigger: declarative, always-on, and enforced regardless of what any
-- future RPC does. This handles the "at most one" half of "exactly one
-- owner, always"; the "at least one" half comes from Task 9.3's atomic
-- create (owner row always created alongside the community) and the
-- owner never being allowed to leave (enforced in that RPC, not here —
-- direct DELETE is denied to every role below regardless).
create unique index community_members_one_owner_idx on public.community_members (community_id) where role = 'owner';

alter table public.community_members enable row level security;

-- A plain self-referential EXISTS subquery directly inside this table's
-- own RLS policy triggers Postgres's "infinite recursion detected in
-- policy" guard (confirmed live while verifying this migration) — the
-- planner can't statically resolve a policy that queries the same table
-- it protects. The fix, matching this schema's own established pattern
-- for exactly this class of problem (is_blocked_pair, used the same way
-- by feed_items_is_visible_to): a small SECURITY DEFINER helper
-- function. SECURITY DEFINER is never inlined by the planner (unlike a
-- plain STABLE SQL function, which risks being inlined right back into
-- the same recursive shape), and runs with the function owner's
-- privileges, bypassing this table's own RLS for its one internal query
-- — the same reason get_profile_by_username needed SECURITY DEFINER to
-- read profile_links despite that table's own strict RLS.
create function public.is_community_member(p_community_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.community_members
    where community_id = p_community_id and user_id = p_user_id
  );
$$;

revoke execute on function public.is_community_member(uuid, uuid) from public, anon;
grant execute on function public.is_community_member(uuid, uuid) to authenticated;

-- Membership visibility, Option A (approved): readable only by fellow
-- members of the same community, not by any authenticated user and not
-- by the row's own user alone. Mirrors follows' own participant-only
-- precedent rather than communities' own fully-open metadata visibility
-- (Task 9.1) — a community's existence is public, its roster is not.
create policy "Members can read their community's membership" on public.community_members
  for select
  to authenticated
  using (public.is_community_member(community_id, auth.uid()));

-- No insert/update/delete policy of any kind, and no grant for those
-- commands either — matching communities' own Task 9.1 posture exactly.
-- Task 9.3's create/join/leave RPCs are the only future write path.
revoke all on public.community_members from public, anon, authenticated;
grant select on public.community_members to authenticated;
