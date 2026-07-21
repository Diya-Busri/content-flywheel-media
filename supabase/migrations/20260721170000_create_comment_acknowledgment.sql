-- Zolop: Phase 9, Task 9.4 — comment acknowledgment ("this helped")
--
-- Schema + write path only. Reading acknowledgment state back through
-- get_feed_item_comments and surfacing it in the client is Task 9.5's
-- job, not this one — feed_item_comments' existing table-wide `grant
-- select ... to authenticated` already covers the new column the moment
-- it exists (see below), so nothing here blocks 9.5 from reading it;
-- this task just doesn't wire that read path up yet.
--
-- acknowledged_at as a nullable timestamp column, not a separate join
-- table, mirrors notifications.read_at exactly: both are inherently
-- 1:1-per-row state (a comment has exactly one feed_item, which has
-- exactly one author — the only person who could ever acknowledge it —
-- the same way a notification has exactly one recipient). A join table
-- is the right shape for a genuinely many-sided relationship (likes,
-- bookmarks); this isn't one.
--
-- Unlike read_at, this isn't exposed as a direct client UPDATE + RLS
-- policy — read_at's only rule is ownership (auth.uid() = recipient_id),
-- expressible directly in a WITH CHECK. Acknowledging has two real
-- validation rules (caller must be the feed item's author; caller
-- cannot acknowledge their own comment) that want friendly raised
-- exceptions rather than a silently-no-op'd RLS mismatch — the same
-- reasoning block_user/create_report already apply. So: two security
-- definer RPCs, the sole write path, same posture as block_user/
-- unblock_user — the caller has no direct grant on this column at all.

alter table public.feed_item_comments
  add column acknowledged_at timestamptz;

comment on column public.feed_item_comments.acknowledged_at is
  'Set once the feed item''s author marks this comment as having helped
   them — see acknowledge_comment/unacknowledge_comment, the only write
   path. Null until acknowledged. Always attributable to the feed item''s
   author; no separate "acknowledged_by" column, the same reasoning
   notifications.read_at needs no "read_by".';

-- Defensive, not load-bearing: feed_item_comments' original UPDATE grant
-- was column-scoped to (status) only, so authenticated never gained
-- direct UPDATE on this new column by default — explicit here so that
-- stays true by design, not by accident, matching this schema's general
-- preference for stating a revoke even where nothing would otherwise
-- grant it.
revoke update (acknowledged_at) on public.feed_item_comments from authenticated, anon, public;

-- acknowledge_comment ---------------------------------------------------

create or replace function public.acknowledge_comment(p_comment_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item_author_id uuid;
  v_commenter_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated.';
  end if;

  select fi.author_id, fic.author_id
  into v_item_author_id, v_commenter_id
  from public.feed_item_comments fic
  join public.feed_items fi on fi.id = fic.feed_item_id
  where fic.id = p_comment_id and fic.status = 'published';

  if not found then
    raise exception 'Comment not found.';
  end if;

  if v_item_author_id <> auth.uid() then
    raise exception 'Only the original poster can mark a comment as helpful.';
  end if;

  if v_commenter_id = auth.uid() then
    raise exception 'You cannot mark your own comment as helpful.';
  end if;

  -- coalesce, not a bare assignment: re-acknowledging an already-
  -- acknowledged comment is a silent no-op that preserves the original
  -- timestamp, the same idempotency posture block_user already has
  -- toward re-blocking an already-blocked account.
  update public.feed_item_comments
  set acknowledged_at = coalesce(acknowledged_at, now())
  where id = p_comment_id;
end;
$$;

comment on function public.acknowledge_comment is
  'Marks a comment as having helped the feed item''s author — the only
   entry point for setting acknowledged_at. Restricted to the item''s
   author acting on someone else''s comment; idempotent. security
   definer — the caller has no direct update grant on this column.';

grant execute on function public.acknowledge_comment(uuid) to authenticated;
revoke execute on function public.acknowledge_comment(uuid) from anon;
revoke execute on function public.acknowledge_comment(uuid) from public;

-- unacknowledge_comment ---------------------------------------------------

create or replace function public.unacknowledge_comment(p_comment_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item_author_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated.';
  end if;

  select fi.author_id
  into v_item_author_id
  from public.feed_item_comments fic
  join public.feed_items fi on fi.id = fic.feed_item_id
  where fic.id = p_comment_id;

  if not found then
    raise exception 'Comment not found.';
  end if;

  if v_item_author_id <> auth.uid() then
    raise exception 'Only the original poster can remove a helpful mark.';
  end if;

  update public.feed_item_comments
  set acknowledged_at = null
  where id = p_comment_id;
end;
$$;

comment on function public.unacknowledge_comment is
  'Reverses acknowledge_comment. Idempotent — unacknowledging a comment
   that was never acknowledged, or that has since been soft-deleted, is
   a silent no-op, the same posture unblock_user already has. Restricted
   to the feed item''s author, same as acknowledge_comment.';

grant execute on function public.unacknowledge_comment(uuid) to authenticated;
revoke execute on function public.unacknowledge_comment(uuid) from anon;
revoke execute on function public.unacknowledge_comment(uuid) from public;
