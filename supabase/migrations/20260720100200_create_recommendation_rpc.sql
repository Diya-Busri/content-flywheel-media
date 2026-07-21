-- Zolop: Opportunity Feed — create_recommendation RPC
--
-- One atomic write across feed_items + recommendations — the
-- create_progress_update pattern applied here: security invoker (RLS on
-- every table still gates every insert; this function's only job is
-- atomicity plus turning a validation failure into a friendly raised
-- exception instead of a raw constraint error).
--
-- Unlike create_progress_update, there is no linked goal to derive
-- goal_category from — p_goal_category is a direct author selection,
-- validated here against the fixed GoalCategory list (packages/shared/
-- src/goals.ts) the same way p_stage_to is validated against the fixed
-- stage list in create_progress_update.
--
-- visibility is hardcoded to 'discoverable' — the approved default for
-- this kind, no user-facing toggle. This is the first kind that actually
-- sets visibility='discoverable' at creation time since Phase 1.
--
-- p_id is optional and normally left null (server generates it), *except*
-- when an image is attached: the recommendation-media storage policy
-- parses the recommendation id out of the upload path's second segment
-- and joins feed_items on it (see the storage migration) — so if the
-- client uploads the image before calling this RPC, the path's id has to
-- already equal the row this call is about to create, not a value chosen
-- afterward. The client (use-create-recommendation.ts) generates the id,
-- uses it as the storage path segment, uploads, then passes the same id
-- here. Text-only recommendations have nothing to pre-reserve a path for,
-- so they simply omit p_id and let the server generate one as before.

create or replace function public.create_recommendation(
  p_title text,
  p_reason text,
  p_link_url text default null,
  p_goal_category text default null,
  p_image_path text default null,
  p_image_width int default null,
  p_image_height int default null,
  p_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid := coalesce(p_id, gen_random_uuid());
begin
  if p_title is null or char_length(trim(p_title)) = 0 then
    raise exception 'A recommendation needs a title.';
  end if;

  if p_reason is null or char_length(trim(p_reason)) = 0 then
    raise exception 'A recommendation needs a reason it was useful.';
  end if;

  if p_goal_category is not null
    and p_goal_category not in (
      'hobby', 'content', 'freelance', 'business', 'career', 'skill', 'wellbeing', 'relationship'
    )
  then
    raise exception 'Unknown goal category.';
  end if;

  if p_link_url is not null and p_link_url !~* '^https?://' then
    raise exception 'Link must be a valid http(s) URL.';
  end if;

  insert into public.feed_items (id, kind, author_id, visibility, goal_category)
  values (v_id, 'recommendation', auth.uid(), 'discoverable', p_goal_category);

  insert into public.recommendations (id, author_id, title, reason, link_url, image_path, image_width, image_height)
  values (v_id, auth.uid(), trim(p_title), trim(p_reason), p_link_url, p_image_path, p_image_width, p_image_height);

  return v_id;
end;
$$;

comment on function public.create_recommendation is
  'Atomically creates a recommendation feed item: the feed_items envelope
   row (visibility always discoverable) and the recommendations detail
   row. security invoker — grants no privilege the caller did not already
   have for their own rows; RLS on every underlying table still applies
   exactly as if the client had inserted each row itself.';

-- This project has a schema-level default-privilege rule that auto-grants
-- execute on every new function to anon/authenticated/service_role at
-- creation time — revoking PUBLIC alone would not be sufficient here (see
-- the memory note from the Opportunity Feed grant audit). This function is
-- only ever called with an active session, so anon's auto-granted execute
-- is explicitly revoked from the start, rather than caught after the fact.
grant execute on function public.create_recommendation(text, text, text, text, text, int, int, uuid) to authenticated;
revoke execute on function public.create_recommendation(text, text, text, text, text, int, int, uuid) from anon;
