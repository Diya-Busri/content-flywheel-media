-- Zolop: Opportunity Feed — create_progress_update RPC
--
-- One atomic write across feed_items + progress_updates + optional
-- progress_update_media + optional user_goals.current_stage sync — the
-- create_profile_with_consent / set_focus_goal pattern applied here:
-- security invoker (RLS on every table still gates every insert; this
-- function's only job is atomicity plus turning an ownership/validity
-- failure into a friendly raised exception instead of a raw RLS error),
-- plpgsql (needed for the media loop and the conditional goal-stage
-- update, unlike the pure-SQL read-only helpers elsewhere in this
-- schema).
--
-- Auto-derives feed_items.goal_category server-side from the linked
-- goal via the existing goal_type_category() function — this is the only
-- way a network-only progress update still benefits from the
-- already-built goal-category ranking bonus in get_opportunity_feed,
-- with zero extra client complexity.
--
-- goal_label is NOT resolved here — the client resolves it (it already
-- holds the full goal row plus packages/shared/src/goals.ts's
-- getGoalType()) and passes it as a plain parameter, since user_goals'
-- own SELECT RLS is self-only and a live join here would only ever see
-- the caller's own goal anyway — irrelevant, since the caller only ever
-- creates updates for their own goals. The stored value is what OTHER
-- viewers see later, which is exactly why the resolution has to happen
-- once, at creation time, not be recomputed per read.

create or replace function public.create_progress_update(
  p_body text,
  p_user_goal_id uuid default null,
  p_goal_label text default null,
  p_stage_to text default null,
  p_media jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid := gen_random_uuid();
  v_goal record;
  v_stage_from text;
  v_goal_category text;
  v_item jsonb;
  v_position smallint := 0;
begin
  if p_body is null or char_length(trim(p_body)) = 0 then
    raise exception 'A progress update needs some text.';
  end if;

  if p_user_goal_id is not null then
    select current_stage, goal_type_slug into v_goal
    from public.user_goals
    where id = p_user_goal_id and user_id = auth.uid() and status = 'active';
    if not found then
      raise exception 'Goal not found, not yours, or not active';
    end if;
    v_stage_from := v_goal.current_stage;
    v_goal_category := public.goal_type_category(v_goal.goal_type_slug);
  elsif p_stage_to is not null then
    raise exception 'A stage change needs a linked goal.';
  end if;

  if p_stage_to is not null and p_stage_to not in ('exploring', 'planning', 'building', 'launched', 'growing') then
    raise exception 'Unknown stage.';
  end if;

  insert into public.feed_items (id, kind, author_id, goal_category)
  values (v_id, 'progress_update', auth.uid(), v_goal_category);

  insert into public.progress_updates (id, author_id, user_goal_id, goal_label, body, stage_from, stage_to)
  values (v_id, auth.uid(), p_user_goal_id, p_goal_label, trim(p_body), v_stage_from, p_stage_to);

  for v_item in select * from jsonb_array_elements(p_media)
  loop
    insert into public.progress_update_media
      (progress_update_id, author_id, position, media_type, storage_path, poster_path, width, height, duration_ms)
    values (
      v_id, auth.uid(), v_position,
      v_item ->> 'media_type', v_item ->> 'storage_path', v_item ->> 'poster_path',
      (v_item ->> 'width')::int, (v_item ->> 'height')::int, (v_item ->> 'duration_ms')::int
    );
    v_position := v_position + 1;
  end loop;

  if p_stage_to is not null and p_stage_to is distinct from v_stage_from then
    update public.user_goals
    set current_stage = p_stage_to
    where id = p_user_goal_id and user_id = auth.uid();
  end if;

  return v_id;
end;
$$;

comment on function public.create_progress_update is
  'Atomically creates a progress_update feed item: the feed_items
   envelope row, the progress_updates detail row, any attached media, and
   (if a stage change was declared) syncs the linked goal''s own
   current_stage in the same transaction. security invoker — grants no
   privilege the caller did not already have for their own rows; RLS on
   every underlying table still applies exactly as if the client had
   inserted each row itself.';

-- This project has a schema-level default-privilege rule that
-- auto-grants execute on every new function to anon/authenticated/
-- service_role at creation time — revoking PUBLIC alone would not be
-- sufficient here (see the memory note from the Opportunity Feed grant
-- audit). This function is only ever called with an active session
-- (mirrors create_profile_with_consent's own calling pattern), so anon's
-- auto-granted execute is explicitly revoked, matching every other
-- authenticated-only function already fixed in this project.
grant execute on function public.create_progress_update(text, uuid, text, text, jsonb) to authenticated;
revoke execute on function public.create_progress_update(text, uuid, text, text, jsonb) from anon;
