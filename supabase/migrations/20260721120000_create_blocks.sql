-- Zolop: Phase 8 — blocking
--
-- blocks records who blocked whom. RLS grants direct client SELECT only
-- (self-only — a blocked user can never read who has blocked them, by
-- design: see is_blocked_pair's own comment on why this must stay
-- asymmetric even though its *effects* are complete mutual invisibility).
-- INSERT/DELETE have no direct grant at all — block_user()/unblock_user()
-- below are the only write path, per explicit instruction, mirroring the
-- exact posture create_feed_item_comment moved to after the Phase 5
-- direct-insert bypass fix: security definer, because the caller has no
-- table grant to act on, with all authorization re-derived from auth.uid()
-- inside the function body rather than trusted from any parameter.

create table public.blocks (
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint blocks_no_self check (blocker_id <> blocked_id)
);

comment on table public.blocks is
  'One row per block. Directional in storage (who blocked whom) but
   complete-mutual in effect — see is_blocked_pair, which every content/
   interaction/notification visibility check in the schema is wired
   through. Only the blocker can ever read their own block rows; the
   blocked party has no read path to this table.';

create index blocks_blocked_id_idx on public.blocks (blocked_id);

alter table public.blocks enable row level security;

create policy "Blockers can read their own blocks"
on public.blocks
for select
to authenticated
using (auth.uid() = blocker_id);

-- No insert/delete policy: block_user()/unblock_user() are the sole write
-- path (security definer, see below) — a policy here would be reachable
-- only if a table grant also existed, and none does.

grant select on public.blocks to authenticated;
revoke insert, update, delete on public.blocks from authenticated, anon, public;

-- is_blocked_pair ---------------------------------------------------------
--
-- The single reusable rule every visibility/interaction check in this
-- schema is wired through (post_is_visible_to, feed_items_is_visible_to,
-- search_users, follows' insert check, notifications) — see the follow-up
-- migration. Symmetric by design: true if EITHER party has blocked the
-- other, regardless of who initiated it, which is what makes the *effect*
-- complete mutual invisibility even though the underlying row is
-- directional. Safe for an anon caller (auth.uid() null): every branch
-- compares against null and returns no rows, the same tolerance
-- post_is_visible_to already has.

create or replace function public.is_blocked_pair(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security invoker
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = p_a and blocked_id = p_b)
       or (blocker_id = p_b and blocked_id = p_a)
  );
$$;

comment on function public.is_blocked_pair is
  'True if either p_a has blocked p_b or p_b has blocked p_a. The one
   reusable rule wired into every content/interaction/notification
   visibility check — see the follow-up migration for every call site.';

grant execute on function public.is_blocked_pair(uuid, uuid) to anon, authenticated;

-- blocks_remove_follows -----------------------------------------------------
--
-- Fires on every block — deletes any existing follow relationship between
-- the pair in either direction, atomically with the block itself. security
-- definer for the same reason notifications_on_new_follow already is: this
-- needs to delete a row the trigger's invoker may not itself hold a grant
-- on the *other* direction of (though follows' own delete policy already
-- allows either participant to remove a relationship — this trigger
-- guarantees both directions are cleared in one step regardless).

create or replace function public.blocks_remove_follows()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.follows
  where (follower_id = new.blocker_id and followee_id = new.blocked_id)
     or (follower_id = new.blocked_id and followee_id = new.blocker_id);
  return new;
end;
$$;

comment on function public.blocks_remove_follows is
  'Removes any follow relationship between a newly-blocked pair, in either
   direction, the moment a block is created. Unblocking does not restore
   it — the same no-memory posture unfollow already has.';

create trigger blocks_remove_follows
after insert on public.blocks
for each row execute function public.blocks_remove_follows();

-- block_user / unblock_user ------------------------------------------------
--
-- The only write path onto blocks. security definer: the caller has no
-- table grant to insert/delete directly (revoked above). Both re-derive
-- the blocker's identity from auth.uid() alone, never a client-supplied
-- "who is blocking" value — impersonation is structurally impossible.

create or replace function public.block_user(p_blocked_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated.';
  end if;

  if p_blocked_id = auth.uid() then
    raise exception 'You cannot block yourself.';
  end if;

  if not exists (select 1 from public.profiles_public where id = p_blocked_id) then
    raise exception 'This account could not be found.';
  end if;

  insert into public.blocks (blocker_id, blocked_id)
  values (auth.uid(), p_blocked_id)
  on conflict (blocker_id, blocked_id) do nothing;
end;
$$;

comment on function public.block_user is
  'Sole entry point for creating a block. Prevents self-blocking, confirms
   the target exists, is idempotent (re-blocking an already-blocked
   account is a silent no-op, not an error). security definer — the
   caller has no direct insert grant on blocks.';

create or replace function public.unblock_user(p_blocked_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated.';
  end if;

  delete from public.blocks
  where blocker_id = auth.uid() and blocked_id = p_blocked_id;
end;
$$;

comment on function public.unblock_user is
  'Sole entry point for removing a block. Idempotent — unblocking an
   account that was never blocked is a silent no-op. Does not restore any
   follow relationship blocks_remove_follows removed; that is a fresh,
   explicit action, the same posture unfollow already has.';

grant execute on function public.block_user(uuid) to authenticated;
revoke execute on function public.block_user(uuid) from anon;
revoke execute on function public.block_user(uuid) from public;

grant execute on function public.unblock_user(uuid) to authenticated;
revoke execute on function public.unblock_user(uuid) from anon;
revoke execute on function public.unblock_user(uuid) from public;

-- get_blocked_accounts ------------------------------------------------------
--
-- Backs the Blocked Accounts settings screen — the one place "who have I
-- blocked" is ever surfaced, and only to the blocker themselves.

create or replace function public.get_blocked_accounts()
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_path text,
  blocked_at timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  select pr.id, pr.username, pr.display_name, pr.avatar_path, b.created_at as blocked_at
  from public.blocks b
  join public.profiles_public pr on pr.id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by b.created_at desc;
$$;

comment on function public.get_blocked_accounts is
  'The caller''s own blocked-accounts list, newest first. Self-scoped via
   auth.uid() = blocker_id, redundantly with blocks'' own RLS.';

grant execute on function public.get_blocked_accounts() to authenticated;
revoke execute on function public.get_blocked_accounts() from anon;
revoke execute on function public.get_blocked_accounts() from public;
