-- Zolop: community challenges (group sprints) — schema + lifecycle/read RPCs
--
-- A community can run a time-boxed challenge ("ship something every day for 7
-- days"); members join and log progress against it. The key design decision:
-- a challenge log entry is NOT a new content type — it is an ordinary progress
-- update tagged with a challenge_id (added below). Logging for a challenge is
-- posting progress, so the composer, feed, cheering and everything else are
-- reused; challenges add only the grouping (challenges + participants) around
-- the progress updates the app already has.
--
-- Follows the communities pattern exactly: tables have RLS with SELECT policies
-- and NO write policies (all writes go through SECURITY DEFINER RPCs), and the
-- RPCs revoke public/anon and grant authenticated. Visibility is
-- member-scoped: only members of a challenge's community can read its
-- challenges/participants, via the same is_community_member() the community
-- RPCs use.

-- challenges ----------------------------------------------------------------

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities (id) on delete cascade,
  creator_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  description text,
  -- How often a participant is meant to log. 'daily' is the V1 default; the
  -- column exists so a weekly cadence needs no schema change later.
  cadence text not null default 'daily',
  starts_on date not null,
  ends_on date not null,
  created_at timestamptz not null default now(),
  constraint challenges_title_length check (char_length(title) between 1 and 100),
  constraint challenges_description_length check (description is null or char_length(description) <= 500),
  constraint challenges_cadence_check check (cadence in ('daily', 'weekly')),
  constraint challenges_dates_check check (ends_on >= starts_on)
);

create index challenges_community_id_idx on public.challenges (community_id);

alter table public.challenges enable row level security;

-- Member-scoped read: challenges belong to a community and are only visible to
-- its members (unlike community metadata, which is open). No write policy —
-- create_challenge (SECURITY DEFINER) is the only insert path.
create policy "Community members can read challenges" on public.challenges
  for select
  to authenticated
  using (public.is_community_member(community_id, auth.uid()));

-- challenge_participants ----------------------------------------------------

create table public.challenge_participants (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (challenge_id, user_id)
);

create index challenge_participants_user_id_idx on public.challenge_participants (user_id);

alter table public.challenge_participants enable row level security;

create policy "Members can read challenge participants" on public.challenge_participants
  for select
  to authenticated
  using (
    exists (
      select 1 from public.challenges c
      where c.id = challenge_id and public.is_community_member(c.community_id, auth.uid())
    )
  );

-- progress_updates.challenge_id: the link that makes a progress update a
-- challenge log entry. Nullable (most progress updates aren't tied to a
-- challenge); on delete set null so removing a challenge never deletes the
-- underlying progress updates — they revert to ordinary updates.
alter table public.progress_updates
  add column challenge_id uuid references public.challenges (id) on delete set null;

create index progress_updates_challenge_id_idx
  on public.progress_updates (challenge_id) where challenge_id is not null;

-- create_challenge ----------------------------------------------------------

-- Only a member of the community may create a challenge in it; the creator is
-- auto-enrolled as a participant, both in one call/transaction. Title/cadence/
-- date validity are enforced by the CHECK constraints above, not re-checked
-- here (nothing to keep in sync), matching create_community's own posture.
create function public.create_challenge(
  p_community_id uuid,
  p_title text,
  p_description text default null,
  p_cadence text default 'daily',
  p_starts_on date default current_date,
  p_ends_on date default current_date
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_challenge_id uuid;
begin
  if not public.is_community_member(p_community_id, auth.uid()) then
    raise exception 'Only community members can create a challenge.';
  end if;

  insert into public.challenges (community_id, creator_id, title, description, cadence, starts_on, ends_on)
  values (p_community_id, auth.uid(), p_title, p_description, coalesce(p_cadence, 'daily'), p_starts_on, p_ends_on)
  returning id into v_challenge_id;

  insert into public.challenge_participants (challenge_id, user_id)
  values (v_challenge_id, auth.uid());

  return v_challenge_id;
end;
$$;

revoke execute on function public.create_challenge(uuid, text, text, text, date, date) from public, anon;
grant execute on function public.create_challenge(uuid, text, text, text, date, date) to authenticated;

-- join_challenge ------------------------------------------------------------

-- Idempotent (already a participant -> no-op success); rejects a nonexistent
-- challenge with a clear message; requires community membership (you join the
-- community to take part in its challenges); tolerates a concurrent duplicate-
-- join race the same way join_community does.
create function public.join_challenge(p_challenge_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_community_id uuid;
begin
  select community_id into v_community_id from public.challenges where id = p_challenge_id;

  if v_community_id is null then
    raise exception 'Challenge not found.';
  end if;

  if not public.is_community_member(v_community_id, auth.uid()) then
    raise exception 'Join the community to take part in its challenges.';
  end if;

  begin
    insert into public.challenge_participants (challenge_id, user_id)
    values (p_challenge_id, auth.uid());
  exception when unique_violation then
    -- Lost a concurrent join race — already a participant either way.
    null;
  end;
end;
$$;

revoke execute on function public.join_challenge(uuid) from public, anon;
grant execute on function public.join_challenge(uuid) to authenticated;

-- get_community_challenges ---------------------------------------------------

-- One community's challenges, most-recently-ending first, each with its
-- participant count and whether the caller has joined. Member-scoped: the
-- is_community_member() gate returns nothing to a non-member (belt-and-braces
-- with the challenges RLS policy). security invoker so RLS/auth.uid() resolve
-- as the caller.
create function public.get_community_challenges(p_community_id uuid)
returns table (
  id uuid,
  title text,
  description text,
  cadence text,
  starts_on date,
  ends_on date,
  creator_id uuid,
  participant_count bigint,
  joined boolean
)
language sql
stable
security invoker
as $$
  select
    c.id, c.title, c.description, c.cadence, c.starts_on, c.ends_on, c.creator_id,
    (select count(*) from public.challenge_participants cp where cp.challenge_id = c.id) as participant_count,
    exists (
      select 1 from public.challenge_participants cp2
      where cp2.challenge_id = c.id and cp2.user_id = auth.uid()
    ) as joined
  from public.challenges c
  where c.community_id = p_community_id
    and public.is_community_member(p_community_id, auth.uid())
  order by c.ends_on desc, c.created_at desc;
$$;

revoke execute on function public.get_community_challenges(uuid) from public, anon;
grant execute on function public.get_community_challenges(uuid) to authenticated;
