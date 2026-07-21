-- Zolop: Phase 9, Task 9.5 — surface acknowledged_at through
-- get_feed_item_comments
--
-- Adds acknowledged_at (Task 9.4) to the existing, unmodified query —
-- every filter condition below is copied verbatim from
-- fix_get_feed_item_comments_blocking_gap.sql, only the selected column
-- list and return signature change. Postgres does not allow
-- CREATE OR REPLACE FUNCTION to change a RETURNS TABLE column list, so
-- this needs an explicit DROP first — which also drops its grants, so
-- they're reissued verbatim below, same as the original migration.
--
-- feed_item_comments' table-wide SELECT grant already covers
-- acknowledged_at automatically (it's a table-level, not column-scoped,
-- grant — the exact distinction Task 9.4's bug fix turned on), so no
-- grant change is needed for the underlying table; only this function's
-- own signature changes.

drop function if exists public.get_feed_item_comments(uuid, bigint, int);

create function public.get_feed_item_comments(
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
  seq bigint,
  acknowledged_at timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    fic.id, fic.feed_item_id, fic.author_id,
    pr.username, pr.display_name, pr.avatar_path,
    fic.body, fic.created_at, fic.seq, fic.acknowledged_at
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
   parent item''s own visibility. Now also returns acknowledged_at (Task
   9.4) so a client can render "marked as helpful" without a second
   round trip. Pass the last row''s seq as the next page''s cursor; omit
   for the first page.';

grant execute on function public.get_feed_item_comments(uuid, bigint, int) to authenticated;
revoke execute on function public.get_feed_item_comments(uuid, bigint, int) from anon;
revoke execute on function public.get_feed_item_comments(uuid, bigint, int) from public;
