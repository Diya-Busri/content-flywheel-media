-- Zolop: T1 (last mile before beta) — new_like notification
--
-- Closes the reward edge for likes: a post's author is told when someone
-- likes their post, the same way new_comment already tells them about a
-- comment. Until now a like moved posts.like_count but produced no signal
-- to the author at all — the single weakest point in the
-- interaction -> founder edge of the core loop.
--
-- Deliberately an exact clone of notifications_on_new_comment
-- (20260720160200), reusing the established pattern rather than inventing
-- one:
--   * security definer — the liker has no insert grant on notifications
--     (same justification as notifications_on_new_follow / _on_new_comment).
--   * skips self-likes (no notification for liking your own post).
--   * NO block check in this trigger, and none is needed: the likes INSERT
--     policy already gates on post_is_visible_to(author), which is
--     block-aware (returns false for a blocked pair, see
--     20260721120200_wire_blocking_into_visibility.sql), so a blocked user
--     cannot insert a like row in the first place; and get_notifications'
--     own read path additionally filters out any notification whose actor
--     is blocked, covering a like-then-block race. Re-checking blocking
--     here would be redundant.
--
-- MVP scope (deliberate, approved): one notification per like insert, no
-- aggregation, no cleanup on unlike. Duplicates from like/unlike/relike
-- are acceptable — notifications is a log, not a state table (the same
-- posture new_comment already takes; a soft-deleted comment's
-- notification is likewise not removed). Posts only: likes are
-- post-scoped, no other kind has a like path.

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check
  check (kind in ('new_follower', 'new_comment', 'system', 'new_like'));

create or replace function public.notifications_on_new_like()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recipient uuid;
begin
  -- posts reuse feed_items.id directly, so the liked post's id is its
  -- feed_items envelope id; author_id lives on feed_items (same lookup
  -- notifications_on_new_comment does).
  select author_id into v_recipient from public.feed_items where id = new.post_id;

  if v_recipient is not null and v_recipient <> new.user_id then
    insert into public.notifications (recipient_id, actor_id, kind, feed_item_id)
    values (v_recipient, new.user_id, 'new_like', new.post_id);
  end if;

  return new;
end;
$$;

comment on function public.notifications_on_new_like is
  'Creates one new_like notification per likes insert, for the liked
   post''s author — skipped when the liker is the author. security definer
   for the same reason notifications_on_new_follow/_on_new_comment are: the
   caller has no insert grant on notifications. No block check here: the
   likes INSERT policy already gates on post_is_visible_to (block-aware),
   and get_notifications filters blocked actors on read.';

revoke execute on function public.notifications_on_new_like() from anon, authenticated;

create trigger likes_notify_new_like
after insert on public.likes
for each row execute function public.notifications_on_new_like();
