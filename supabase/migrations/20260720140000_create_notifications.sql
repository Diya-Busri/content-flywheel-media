-- Zolop: Phase 3 — notifications
--
-- Scope for this phase is deliberately narrow: 'new_follower' (real, wired
-- to a trigger on follows) and 'system' (admin-authored directly, no
-- client insert path at all). 'new_comment' is included in the kind check
-- constraint as a placeholder value only — comments are not creatable
-- anywhere in the schema yet (see comments/feed_item_comments, both
-- schema-stubbed with zero insertable rows), and which of those two
-- tables ultimately backs a comment notification is a Phase 5 decision,
-- not this phase's to make. feed_item_id is nullable now so that future
-- work has somewhere to point without a column-add migration; no
-- comment_id column exists, and neither comment table is touched here.
--
-- No client insert policy anywhere: every row is either trigger-authored
-- (security definer, same posture as bump_post_counter) or, for 'system',
-- authored directly against the database outside the app entirely. This
-- is intentionally the only table so far with zero insert path through
-- PostgREST.

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete cascade,
  kind text not null check (kind in ('new_follower', 'new_comment', 'system')),
  feed_item_id uuid references public.feed_items (id) on delete cascade,
  body text check (char_length(body) <= 500),
  read_at timestamptz,
  seq bigint generated always as identity,
  created_at timestamptz not null default now()
);

comment on table public.notifications is
  'One row per notification. actor_id is null for system notifications.
   feed_item_id is reserved for a future comment notification (Phase 5)
   and unused by anything created in this phase. No client insert path —
   every row comes from a security definer trigger or direct admin
   authorship.';

create index notifications_recipient_seq_idx on public.notifications (recipient_id, seq desc);
create index notifications_recipient_unread_idx on public.notifications (recipient_id) where read_at is null;

alter table public.notifications enable row level security;

create policy "Recipients can read their own notifications"
on public.notifications
for select
to authenticated
using (auth.uid() = recipient_id);

-- Only read_at is grantable below, so this policy's with check is really
-- just confirming the row still belongs to the caller after the update —
-- the column grant itself is what stops recipient/actor/kind/body/
-- feed_item_id/created_at from ever appearing in a client UPDATE.
create policy "Recipients can mark their own notifications read"
on public.notifications
for update
to authenticated
using (auth.uid() = recipient_id)
with check (auth.uid() = recipient_id);

grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- new-follower trigger --------------------------------------------------
--
-- Fires on every follows insert regardless of resulting status (pending
-- or accepted) — a private account owner is still told someone wants to
-- follow them, even though (a known, already-flagged gap) there's no
-- approval UI yet. follows' own primary key (follower_id, followee_id)
-- makes a duplicate follow attempt fail before this trigger ever runs a
-- second time for the same pair, so no duplicate-alert guard is needed
-- here.

create or replace function public.notifications_on_new_follow()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications (recipient_id, actor_id, kind)
  values (new.followee_id, new.follower_id, 'new_follower');
  return new;
end;
$$;

comment on function public.notifications_on_new_follow is
  'Creates one new_follower notification per follows insert. security
   definer because the caller has no insert grant on notifications at
   all — the same class of justification bump_post_counter already uses
   for columns it, not the caller, is meant to write.';

create trigger follows_notify_new_follower
after insert on public.follows
for each row execute function public.notifications_on_new_follow();

-- get_notifications -------------------------------------------------------

create or replace function public.get_notifications(
  p_cursor_seq bigint default null,
  p_limit int default 20
)
returns table (
  id uuid,
  kind text,
  actor_id uuid,
  actor_username text,
  actor_display_name text,
  actor_avatar_path text,
  feed_item_id uuid,
  body text,
  read_at timestamptz,
  created_at timestamptz,
  seq bigint
)
language sql
stable
security invoker
as $$
  select
    n.id, n.kind, n.actor_id,
    pr.username, pr.display_name, pr.avatar_path,
    n.feed_item_id, n.body, n.read_at, n.created_at, n.seq
  from public.notifications n
  left join public.profiles_public pr on pr.id = n.actor_id
  where n.recipient_id = auth.uid()
    and (p_cursor_seq is null or n.seq < p_cursor_seq)
  order by n.seq desc
  limit p_limit;
$$;

comment on function public.get_notifications is
  'Paginated notification list for the caller only (recipient_id =
   auth.uid(), enforced here and redundantly by RLS). Pass the last row''s
   seq as the next page''s cursor; omit for the first page.';

grant execute on function public.get_notifications(bigint, int) to authenticated;
revoke execute on function public.get_notifications(bigint, int) from anon;
revoke execute on function public.get_notifications(bigint, int) from public;

-- get_unread_notification_count -------------------------------------------

create or replace function public.get_unread_notification_count()
returns int
language sql
stable
security invoker
as $$
  select count(*)::int
  from public.notifications
  where recipient_id = auth.uid() and read_at is null;
$$;

comment on function public.get_unread_notification_count is
  'Count of the caller''s own unread notifications, for the Alerts tab
   badge.';

grant execute on function public.get_unread_notification_count() to authenticated;
revoke execute on function public.get_unread_notification_count() from anon;
revoke execute on function public.get_unread_notification_count() from public;
