-- Zolop: Phase 5 bug fix — close the direct-insert bypass on feed_item_comments
--
-- create_feed_item_comment was written security invoker, meaning it
-- inserted using the caller's own privileges — which rode on the same
-- INSERT grant/RLS policy feed_item_comments already had from Phase 3
-- (back when a direct client insert was the intended design). The RPC
-- was therefore an alternative path, not the sole one: a client could
-- always bypass it and insert directly, contradicting the explicit
-- requirement that creation only succeed through this function.
--
-- Fix: revoke the direct INSERT grant, and make the function security
-- definer — the same posture notifications_on_new_follow/
-- bump_post_counter already use for the same class of reason (the caller
-- has no grant on what the function needs to write). Because security
-- definer bypasses RLS for this function's own operations, the
-- feed_items_is_visible_to() check RLS was implicitly providing is now
-- re-checked explicitly inside the function body — dropping it here would
-- silently regress "clients cannot comment on a feed item they are not
-- permitted to view." author_id was already hardcoded to auth.uid()
-- (never client-supplied), so impersonation was never possible either way
-- and needs no additional check.
--
-- SELECT and UPDATE (status) grants on feed_item_comments are untouched —
-- soft-delete is an existing capability outside this fix's scope.

revoke insert on public.feed_item_comments from authenticated, anon, public;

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
        fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language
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
  'Single creation entry point for comments on any feed_items kind.
   security definer — the caller has no direct INSERT grant on
   feed_item_comments at all (revoked above), so this function is the
   only path. Re-checks feed_items_is_visible_to() explicitly, since RLS
   does not run for this function''s own operations; author_id is always
   auth.uid(), never client-supplied.';

grant execute on function public.create_feed_item_comment(uuid, text) to authenticated;
revoke execute on function public.create_feed_item_comment(uuid, text) from anon;
revoke execute on function public.create_feed_item_comment(uuid, text) from public;
