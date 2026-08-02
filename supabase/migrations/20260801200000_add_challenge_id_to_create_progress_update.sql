-- Zolop: log a progress update against a challenge
--
-- The link column (progress_updates.challenge_id) shipped with the challenges
-- schema; this teaches create_progress_update to set it, so "log for a
-- challenge" is just posting a progress update with p_challenge_id filled in —
-- the whole point of the challenge design (no separate logging path).
--
-- Rebased on the current definition (20260722220000, which added p_purpose),
-- NOT the original — so p_purpose and its allow-list are preserved. Same
-- behaviour as before when p_challenge_id is null (the default), so every
-- existing caller is unaffected. When it IS provided, the caller must be a
-- participant of that challenge (you join the challenge to log to it) — the one
-- new rule.
--
-- The new trailing parameter changes the signature, so drop the current 6-arg
-- version first — a plain CREATE OR REPLACE would leave two overloads and
-- PostgREST unable to choose between them.
drop function if exists public.create_progress_update(text, uuid, text, text, jsonb, text);

create function public.create_progress_update(
  p_body text,
  p_user_goal_id uuid default null,
  p_goal_label text default null,
  p_stage_to text default null,
  p_media jsonb default '[]'::jsonb,
  p_purpose text default null,
  p_challenge_id uuid default null
)
returns uuid
language plpgsql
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

  -- Purpose allow-list — see create_post's identical check.
  if p_purpose is not null and p_purpose not in ('idea', 'update', 'milestone', 'question', 'showcase') then
    raise exception 'Unknown post purpose.';
  end if;

  -- Challenge logging requires participation — you join the challenge to log
  -- to it. Null (the default) skips the check entirely, so ordinary updates
  -- are unaffected.
  if p_challenge_id is not null and not exists (
    select 1 from public.challenge_participants cp
    where cp.challenge_id = p_challenge_id and cp.user_id = auth.uid()
  ) then
    raise exception 'Join the challenge to log to it.';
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

  insert into public.progress_updates (id, author_id, user_goal_id, goal_label, body, stage_from, stage_to, purpose, challenge_id)
  values (v_id, auth.uid(), p_user_goal_id, p_goal_label, trim(p_body), v_stage_from, p_stage_to, p_purpose, p_challenge_id);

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
  'Atomically creates a progress_update feed item plus its media rows and an
   optional linked-goal stage change. p_purpose (Task 7.2) is validated against
   the five-value allow-list. p_challenge_id (optional) tags the update as a
   log entry for a community challenge — the caller must be a participant.';

grant execute on function public.create_progress_update(text, uuid, text, text, jsonb, text, uuid) to authenticated;
revoke execute on function public.create_progress_update(text, uuid, text, text, jsonb, text, uuid) from anon, public;
