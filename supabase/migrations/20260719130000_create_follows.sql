-- Zolop: Home Feed (Phase 1) — follows
--
-- The social graph. Created before posts/likes/etc. because the feed's
-- and posts' visibility rules both depend on it (see post_is_visible_to,
-- defined in the next migration).
--
-- follows is the first two-party relationship table in the schema — every
-- existing table so far is a single-owner resource (auth.uid() = user_id).
-- That means it deliberately breaks two baselines this schema otherwise
-- follows everywhere else:
--   1. Two-party SELECT (both the follower and the followee can read the
--      row), not self-only.
--   2. A DELETE policy (unfollow, or reject a pending request) — but
--      user_memory already establishes "no delete" is a default for this
--      schema, not a law, when a row represents live, user-reversible
--      state rather than history.

create table public.follows (
  follower_id uuid not null references auth.users (id) on delete cascade,
  followee_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  primary key (follower_id, followee_id),
  constraint follows_no_self check (follower_id <> followee_id)
);

comment on table public.follows is
  'One row per follow relationship or request. status starts pending for a
   private followee and accepted for a public one — see
   follows_set_initial_status, which enforces this in the database rather
   than trusting the client to send the right value.';

create index follows_followee_idx on public.follows (followee_id, status);

-- The client's INSERT policy below only proves "this is genuinely my own
-- follow row" (auth.uid() = follower_id) — it cannot also stop a client
-- from setting status = 'accepted' directly against a private account, so
-- that decision has to be made by the database itself, unconditionally,
-- for every insert.
create or replace function public.follows_set_initial_status()
returns trigger
language plpgsql
as $$
begin
  if exists (
    select 1 from public.profiles_public pr
    where pr.id = new.followee_id and pr.is_private = false
  ) then
    new.status := 'accepted';
    new.responded_at := now();
  else
    new.status := 'pending';
    new.responded_at := null;
  end if;
  return new;
end;
$$;

create trigger follows_set_initial_status
before insert on public.follows
for each row
execute function public.follows_set_initial_status();

alter table public.follows enable row level security;

create policy "Participants can read their follow relationships"
on public.follows
for select
to authenticated
using (auth.uid() in (follower_id, followee_id));

create policy "Users can create their own follow requests"
on public.follows
for insert
to authenticated
with check (auth.uid() = follower_id);

-- Only the followee can transition pending -> accepted (approving a
-- request on a private account). The follower has no update path — to
-- change their mind they unfollow (delete) and re-request.
create policy "Followees can accept pending requests"
on public.follows
for update
to authenticated
using (auth.uid() = followee_id)
with check (auth.uid() = followee_id);

create policy "Participants can remove a follow relationship"
on public.follows
for delete
to authenticated
using (auth.uid() in (follower_id, followee_id));

grant select, insert, update, delete on public.follows to authenticated;
