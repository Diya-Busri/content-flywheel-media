-- Zolop: hotfix — restore create_feed_item_comment after the Task 9.5
-- feed_items_is_visible_to signature change
--
-- Task 9.5 (20260724120000) dropped the 9-argument feed_items_is_visible_to
-- and replaced it with a 10-argument version (trailing p_community_id),
-- updating every call site its own census found. create_feed_item_comment
-- — the RPC that creates a comment, distinct from get_feed_item_comments,
-- which reads them — was not among the sites that census covered, and its
-- own verification never exercised comment creation (only reading
-- comments and reporting were tested), so the gap went live undetected.
-- Since that migration shipped, every call to create_feed_item_comment has
-- raised 42883 (function does not exist) — commenting on any feed item has
-- been completely broken for every user, unrelated to communities or mute
-- entirely.
--
-- Pure restoration, nothing else: the one call gains the same trailing
-- fi.community_id argument every other caller already received in Task
-- 9.5, with no other behavioural change. No signature change on
-- create_feed_item_comment itself (same params, same return type), so a
-- plain CREATE OR REPLACE suffices and its existing grants (authenticated
-- only, confirmed live before this migration) are untouched.

create or replace function public.create_feed_item_comment(
  p_feed_item_id uuid,
  p_body text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_body text := nullif(trim(coalesce(p_body, '')), '');
begin
  if v_body is null then
    raise exception 'A comment needs some text.';
  end if;

  if char_length(v_body) > 2200 then
    raise exception 'Comment is too long.';
  end if;

  if not exists (
    select 1 from public.feed_items fi
    where fi.id = p_feed_item_id
      and fi.status = 'published'
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category,
        fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
  ) then
    raise exception 'This item is not available to comment on.';
  end if;

  insert into public.feed_item_comments (feed_item_id, author_id, body)
  values (p_feed_item_id, auth.uid(), v_body)
  returning id into v_id;

  return v_id;
end;
$$;

comment on function public.create_feed_item_comment is
  'Creates a comment on a feed item, gated by the same
   feed_items_is_visible_to() predicate as every other feed query.
   Restored to the current 10-parameter signature (hotfix, post Task 9.5 —
   see this migration''s header) after a call-site gap left it calling a
   signature that no longer existed.';
