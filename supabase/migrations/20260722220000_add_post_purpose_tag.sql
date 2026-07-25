-- Zolop: Year 1 Phase 7 (Task 7.2) — optional purpose tag on posts and
-- progress updates.
--
-- Infrastructure-only, per the approved plan: adds the column, the RPC
-- parameter, and server-side validation on both posts and
-- progress_updates. No feed RPC, no composer UI, no feature flag — those
-- are Task 7.3's job. Nothing reads this column yet; every existing feed
-- RPC (get_home_feed, get_opportunity_feed, get_profile_feed,
-- search_feed_items) projects named columns/jsonb_build_object keys
-- explicitly, confirmed live before writing this migration, so adding
-- the column changes none of their output shapes.
--
-- IMPORTANT — keep this allow-list synchronized by hand with
-- packages/shared/src/post-purposes.ts's POST_PURPOSES. SQL cannot
-- import a TypeScript constant, so the five slugs below
-- ('idea', 'update', 'milestone', 'question', 'showcase') are duplicated
-- deliberately, not accidentally — the same posture this schema already
-- has for action_plan_template_for_stage/ACTION_PLAN_TEMPLATES and
-- create_post's own v_max_video_duration_ms/MAX_VIDEO_DURATION_MS pair.
-- If Task 7.1's taxonomy ever changes, this check constraint and both
-- RPCs' validation below must change in the same migration.
--
-- Nullable, no default: omitted and explicit NULL are the same value at
-- the column level, and every existing caller (both create RPCs' current
-- signatures, every already-published row) continues to work completely
-- unchanged — this is a purely additive, backward-compatible change.

alter table public.posts add column purpose text;

alter table public.posts add constraint posts_purpose_check
  check (purpose is null or purpose in ('idea', 'update', 'milestone', 'question', 'showcase'));

comment on column public.posts.purpose is
  'Optional structured post purpose (Phase 7, Task 7.1''s taxonomy). Must
   stay synchronized by hand with packages/shared/src/post-purposes.ts''s
   POST_PURPOSES — see this migration''s own header comment. NULL means
   no purpose was set; not user-visible anywhere yet (Task 7.3).';

alter table public.progress_updates add column purpose text;

alter table public.progress_updates add constraint progress_updates_purpose_check
  check (purpose is null or purpose in ('idea', 'update', 'milestone', 'question', 'showcase'));

comment on column public.progress_updates.purpose is
  'Optional structured post purpose (Phase 7, Task 7.1''s taxonomy) — same
   five-value allow-list as posts.purpose, kept in sync by hand with the
   same canonical shared config. See posts.purpose''s own comment.';

-- create_post -----------------------------------------------------------
--
-- Signature change (new p_purpose parameter), so this is a genuine
-- DROP + CREATE, not a body-only CREATE OR REPLACE — same lesson as every
-- prior signature change in this codebase. Validation is placed alongside
-- the existing top-level p_format check, before the idempotency guard —
-- the guard itself is untouched: it already returns p_id before any
-- insert is attempted on a retry, so purpose needs no special retry-path
-- handling of its own, exactly like caption/media already don't.

drop function public.create_post(text, text, jsonb, uuid);

create function public.create_post(
  p_caption text default null,
  p_format text default 'text',
  p_media jsonb default '[]'::jsonb,
  p_id uuid default null,
  p_purpose text default null
)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_id uuid := coalesce(p_id, gen_random_uuid());
  v_media jsonb := coalesce(p_media, '[]'::jsonb);
  v_media_count int;
  v_item jsonb;
  v_position int;
  v_seen_positions int[] := '{}';
  v_media_type text;
  v_storage_path text;
  v_poster_path text;
  v_width int;
  v_height int;
  v_duration_ms int;
  -- Must match packages/shared/src/feed.ts's MAX_VIDEO_DURATION_MS —
  -- these two values are not mechanically single-sourced (Postgres cannot
  -- import a TypeScript constant) and must be updated together by hand if
  -- this ever changes. Not a function parameter: the caller must never be
  -- able to control this ceiling.
  v_max_video_duration_ms constant int := 60000;
begin
  if jsonb_typeof(v_media) <> 'array' then
    raise exception 'p_media must be an array.';
  end if;

  if p_format not in ('text', 'photo', 'video') then
    raise exception 'Unsupported post format.';
  end if;

  -- Purpose allow-list — see this migration's own header comment on
  -- keeping this synchronized by hand with POST_PURPOSES.
  if p_purpose is not null and p_purpose not in ('idea', 'update', 'milestone', 'question', 'showcase') then
    raise exception 'Unknown post purpose.';
  end if;

  v_media_count := jsonb_array_length(v_media);

  if p_format = 'text' then
    if v_media_count <> 0 then
      raise exception 'A text post cannot have media.';
    end if;
    if p_caption is null or char_length(trim(p_caption)) = 0 then
      raise exception 'A text post needs some text.';
    end if;
  elsif p_format = 'photo' then
    if v_media_count <> 1 then
      raise exception 'A photo post needs exactly one media item.';
    end if;
  elsif p_format = 'video' then
    if v_media_count <> 1 then
      raise exception 'A video post needs exactly one media item.';
    end if;
  end if;

  -- Validation-only pass — every media item is checked exactly as before,
  -- but nothing is inserted here. This must run to completion (or raise)
  -- before the idempotency guard below, so a retry with a malformed
  -- payload always fails validation instead of short-circuiting.
  for v_item in select * from jsonb_array_elements(v_media)
  loop
    if not (v_item ? 'position') or jsonb_typeof(v_item -> 'position') <> 'number' then
      raise exception 'Each media item needs an integer position.';
    end if;
    if (v_item ->> 'position') !~ '^-?[0-9]+$' then
      raise exception 'Each media item''s position must be a whole number.';
    end if;
    v_position := (v_item ->> 'position')::int;
    if v_position < 0 or v_position > 9 then
      raise exception 'Media position must be between 0 and 9.';
    end if;
    if v_position = any(v_seen_positions) then
      raise exception 'Media positions must be unique.';
    end if;
    v_seen_positions := array_append(v_seen_positions, v_position);

    v_media_type := v_item ->> 'media_type';
    v_storage_path := v_item ->> 'storage_path';
    v_poster_path := v_item ->> 'poster_path';
    v_duration_ms := nullif(v_item ->> 'duration_ms', '')::int;

    if v_storage_path is null or char_length(trim(v_storage_path)) = 0 then
      raise exception 'Each media item needs a storage path.';
    end if;

    if p_format = 'photo' and v_media_type <> 'image' then
      raise exception 'A photo post''s media must be an image.';
    end if;

    if p_format = 'video' then
      if v_media_type <> 'video' then
        raise exception 'A video post''s media must be a video.';
      end if;
      if v_duration_ms is null or v_duration_ms <= 0 then
        raise exception 'A video needs a positive duration.';
      end if;
      if v_duration_ms > v_max_video_duration_ms then
        raise exception 'Video exceeds the maximum allowed duration.';
      end if;
      if v_poster_path is null or char_length(trim(v_poster_path)) = 0 then
        raise exception 'A video post needs a poster image.';
      end if;
    end if;
  end loop;

  -- Idempotency guard — unchanged from before this migration. Reached
  -- only once the entire request (top-level, including purpose, and
  -- every media item) has already been proven valid. A retry with the
  -- same p_id returns the already-created row's id here, before ever
  -- reaching the insert below — purpose needs no special handling to
  -- stay retry-safe, it simply never gets a chance to run twice.
  if p_id is not null and exists (
    select 1 from public.posts where id = p_id and author_id = auth.uid()
  ) then
    return p_id;
  end if;

  insert into public.feed_items (id, kind, author_id, visibility)
  values (v_id, 'post', auth.uid(), 'network');

  insert into public.posts (id, author_id, format, caption, purpose)
  values (v_id, auth.uid(), p_format, nullif(trim(coalesce(p_caption, '')), ''), p_purpose);

  for v_item in select * from jsonb_array_elements(v_media)
  loop
    v_position := (v_item ->> 'position')::int;
    v_media_type := v_item ->> 'media_type';
    v_storage_path := v_item ->> 'storage_path';
    v_poster_path := v_item ->> 'poster_path';
    v_width := nullif(v_item ->> 'width', '')::int;
    v_height := nullif(v_item ->> 'height', '')::int;
    v_duration_ms := nullif(v_item ->> 'duration_ms', '')::int;

    insert into public.post_media
      (post_id, author_id, position, media_type, storage_path, poster_path, width, height, duration_ms)
    values
      (v_id, auth.uid(), v_position, v_media_type, v_storage_path, v_poster_path, v_width, v_height, v_duration_ms);
  end loop;

  return v_id;
end;
$$;

comment on function public.create_post is
  'Atomically creates a post feed item plus its media rows. p_purpose is
   optional (Task 7.2) and validated against the same five-value
   allow-list as posts.purpose''s own check constraint — see this
   migration''s header comment on keeping both synchronized with
   packages/shared/src/post-purposes.ts by hand. Retains Task 3.6''s p_id
   idempotency guard unchanged.';

grant execute on function public.create_post(text, text, jsonb, uuid, text) to authenticated;
revoke execute on function public.create_post(text, text, jsonb, uuid, text) from anon;
revoke execute on function public.create_post(text, text, jsonb, uuid, text) from public;

-- create_progress_update --------------------------------------------------
--
-- Signature change, same DROP + CREATE treatment. Unlike create_post,
-- this function has no p_id/idempotency concept at all (Task 3.6
-- explicitly left this RPC out of scope for that fix) — so there is no
-- retry-path interaction to reason about here; p_purpose is just one
-- more plain parameter, validated the same way, inserted the same way.

drop function public.create_progress_update(text, uuid, text, text, jsonb);

create function public.create_progress_update(
  p_body text,
  p_user_goal_id uuid default null,
  p_goal_label text default null,
  p_stage_to text default null,
  p_media jsonb default '[]'::jsonb,
  p_purpose text default null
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

  -- Purpose allow-list — see create_post's identical check and this
  -- migration's own header comment on keeping this synchronized by hand
  -- with POST_PURPOSES.
  if p_purpose is not null and p_purpose not in ('idea', 'update', 'milestone', 'question', 'showcase') then
    raise exception 'Unknown post purpose.';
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

  insert into public.progress_updates (id, author_id, user_goal_id, goal_label, body, stage_from, stage_to, purpose)
  values (v_id, auth.uid(), p_user_goal_id, p_goal_label, trim(p_body), v_stage_from, p_stage_to, p_purpose);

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
  'Atomically creates a progress_update feed item plus its media rows and
   an optional linked-goal stage change. p_purpose is optional (Task 7.2)
   and validated against the same five-value allow-list as
   progress_updates.purpose''s own check constraint — see this
   migration''s header comment. No p_id/idempotency concept exists for
   this RPC (unchanged from before this migration).';

grant execute on function public.create_progress_update(text, uuid, text, text, jsonb, text) to authenticated;
revoke execute on function public.create_progress_update(text, uuid, text, text, jsonb, text) from anon;
revoke execute on function public.create_progress_update(text, uuid, text, text, jsonb, text) from public;
