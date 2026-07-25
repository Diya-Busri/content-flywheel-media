-- Zolop: Year 1 Phase 2 (Task 2.4) — structured external profile links.
--
-- profile_links is deliberately NOT modeled like blocks/reports (RPC-only
-- write path, no direct client grant): a profile's own links are pure
-- self-service data with no cross-user validation rule beyond ownership,
-- so RLS alone (auth.uid() = profile_id) is the correct boundary, matching
-- this codebase's existing "profiles-family tables use direct RLS-gated
-- access, not RPCs, for self-service reads/writes" convention (the same
-- reasoning updateProfile() and useProfileMediaUpload() already rely on).
--
-- RLS is strictly self-only for EVERY operation, including SELECT — there
-- is no general cross-user-readable policy on this table at all. That is
-- the resolved design for viewer-facing retrieval: another user's links
-- are only ever reachable through get_profile_by_username's own
-- LEFT JOIN LATERAL (below), which already re-derives and enforces the
-- is_blocked_pair check before returning anything. profile_links itself
-- is never independently queryable by anyone but its owner, so it cannot
-- become a second, parallel visibility mechanism that bypasses blocking.

create table public.profile_links (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  url text not null,
  label text,
  position smallint not null default 0,
  created_at timestamptz not null default now()
);

comment on table public.profile_links is
  'A profile owner''s external links (up to 5, enforced by
   profile_links_enforce_max_five below). Never independently readable by
   anyone but the owner — see get_profile_by_username for the sole
   viewer-facing retrieval path, which is block-aware.';

create index profile_links_profile_id_idx on public.profile_links (profile_id);

alter table public.profile_links enable row level security;

create policy "Users can view their own profile links"
on public.profile_links
for select
to authenticated
using (auth.uid() = profile_id);

create policy "Users can add their own profile links"
on public.profile_links
for insert
to authenticated
with check (auth.uid() = profile_id);

create policy "Users can update their own profile links"
on public.profile_links
for update
to authenticated
using (auth.uid() = profile_id)
with check (auth.uid() = profile_id);

create policy "Users can delete their own profile links"
on public.profile_links
for delete
to authenticated
using (auth.uid() = profile_id);

grant select, insert, update, delete on public.profile_links to authenticated;
revoke all on public.profile_links from anon, public;

-- profile_links_enforce_max_five --------------------------------------------
--
-- A counting BEFORE INSERT trigger, not a check-constraint-plus-unique-
-- position trick (the mechanism post_media uses for its own 10-item cap) —
-- deliberately matching the architecture audit's explicit "a trigger
-- enforcing a maximum of 5 links" rather than substituting a different
-- mechanism. security invoker (the default) is correct and sufficient
-- here: NEW.profile_id is always the caller's own id (INSERT's own WITH
-- CHECK already guarantees that), so the count query only ever reads rows
-- the caller's own SELECT policy already permits them to see — no
-- elevated privilege is needed to enforce this.

create or replace function public.profile_links_enforce_max_five()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if (select count(*) from public.profile_links where profile_id = new.profile_id) >= 5 then
    raise exception 'You can only add up to 5 links.';
  end if;
  return new;
end;
$$;

comment on function public.profile_links_enforce_max_five is
  'Rejects a 6th+ link for the same profile_id. Runs security invoker: the
   count it reads is always the caller''s own rows (NEW.profile_id is
   always auth.uid(), enforced by this table''s own INSERT policy), so no
   elevated privilege is needed.';

create trigger profile_links_enforce_max_five
before insert on public.profile_links
for each row execute function public.profile_links_enforce_max_five();

-- get_profile_by_username: DROP + CREATE #2 within Phase 2 --------------
--
-- Return shape gains `links jsonb`, aggregated via LEFT JOIN LATERAL —
-- this is a signature change (new output column), not a body-only edit,
-- so CREATE OR REPLACE FUNCTION cannot do it (same lesson as
-- create_post/get_opportunity_feed's Task 9.8 history, and this
-- function's own first DROP/CREATE in the banner-path migration).
--
-- Changes from security invoker to security definer specifically so this
-- function can read the target profile's profile_links rows despite that
-- table's strictly self-only RLS — the same "must see across users, but
-- only through one controlled gate" reasoning is_blocked_pair itself is
-- built on. The query body's own filtering (username match, then
-- is_blocked_pair) is what enforces correctness, not the security mode;
-- switching to definer only changes whose privileges the query executes
-- with, and search_path stays pinned to 'public' below specifically
-- because that pinning is now load-bearing (an unpinned search_path on a
-- definer function is a real privilege-escalation vector). The
-- is_blocked_pair filter is unchanged and still governs the WHERE clause
-- that determines the function's entire output row set — a blocked-
-- either-direction lookup still returns zero rows, not a row with an
-- empty-but-present `links` field, exactly like every other column this
-- function returns.

drop function public.get_profile_by_username(text);

create function public.get_profile_by_username(p_username text)
returns table (
  id uuid,
  username text,
  display_name text,
  bio text,
  avatar_path text,
  is_private boolean,
  created_at timestamptz,
  banner_path text,
  links jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select
    pr.id, pr.username, pr.display_name, pr.bio, pr.avatar_path, pr.is_private, pr.created_at, pr.banner_path,
    coalesce(pl.links, '[]'::jsonb) as links
  from public.profiles_public pr
  left join lateral (
    select jsonb_agg(
      jsonb_build_object('id', l.id, 'url', l.url, 'label', l.label, 'position', l.position)
      order by l.position
    ) as links
    from public.profile_links l
    where l.profile_id = pr.id
  ) pl on true
  where lower(pr.username) = lower(p_username)
    and not public.is_blocked_pair(auth.uid(), pr.id);
$$;

grant execute on function public.get_profile_by_username(text) to authenticated;
revoke execute on function public.get_profile_by_username(text) from anon;
revoke execute on function public.get_profile_by_username(text) from public;
