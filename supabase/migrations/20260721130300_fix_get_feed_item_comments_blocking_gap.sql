-- Zolop: Phase 8 bug fix — get_feed_item_comments never got wired into
-- blocking
--
-- wire_blocking_into_visibility.sql patched every existing choke point it
-- identified, but get_feed_item_comments (created earlier, in
-- 20260720160200) was missed. It only gates on the *parent feed item's*
-- visibility (via feed_items_is_visible_to on the item's own author), not
-- on each individual comment's author — so if the item's author is
-- viewable (trivially true for your own post) a blocked commenter's
-- earlier comment on it kept showing up. Confirmed live: after A blocked
-- B, B's pre-existing comment on A's own post was still returned to A.
--
-- Fixed the same way get_notifications already filters its own per-row
-- actor (see wire_blocking_into_visibility.sql) — one added condition,
-- no restructuring, no change to the parent-item gate.

create or replace function public.get_feed_item_comments(
  p_feed_item_id uuid,
  p_cursor_seq bigint default null,
  p_limit int default 20
)
returns table (
  id uuid,
  feed_item_id uuid,
  author_id uuid,
  author_username text,
  author_display_name text,
  author_avatar_path text,
  body text,
  created_at timestamptz,
  seq bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    fic.id, fic.feed_item_id, fic.author_id,
    pr.username, pr.display_name, pr.avatar_path,
    fic.body, fic.created_at, fic.seq
  from public.feed_item_comments fic
  join public.profiles_public pr on pr.id = fic.author_id
  where fic.feed_item_id = p_feed_item_id
    and fic.status = 'published'
    and not public.is_blocked_pair(auth.uid(), fic.author_id)
    and exists (
      select 1 from public.feed_items fi
      where fi.id = fic.feed_item_id
        and fi.status = 'published'
        and public.feed_items_is_visible_to(
          fi.author_id, fi.visibility, fi.status, fi.goal_category,
          fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language
        )
    )
    and (p_cursor_seq is null or fic.seq < p_cursor_seq)
  order by fic.seq desc
  limit p_limit;
$$;

comment on function public.get_feed_item_comments is
  'Newest-first comment list for one feed item, gated by the same
   feed_items_is_visible_to() predicate as every other feed query, plus a
   per-comment-author block check (either direction) independent of the
   parent item''s own visibility — see this migration''s header for why
   the item-level gate alone was not enough. Pass the last row''s seq as
   the next page''s cursor; omit for the first page.';
