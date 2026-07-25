-- Zolop: Year 1 Phase 3 (Task 3.1) — restructure create_post to accept a
-- media array and allow format = 'video'.
--
-- Signature change (flat p_image_path/p_image_width/p_image_height ->
-- p_media jsonb array), so this is a genuine DROP + CREATE, not a body-only
-- CREATE OR REPLACE — same lesson as every prior signature change in this
-- codebase (get_profile_by_username x3, get_opportunity_feed, Task 9.8's
-- own history). posts.format and post_media's columns (media_type,
-- duration_ms, poster_path, position) already support video — this task
-- is RPC-only, no schema migration needed.
--
-- Deliberately diverges from create_progress_update's own convention in
-- one respect: this function reads and validates an explicit `position`
-- from each p_media element rather than deriving it from array/loop
-- order. create_progress_update assigns position by loop counter and has
-- no position field in its own p_media shape; that function is untouched
-- by this migration. The approved Task 3.1 spec explicitly lists
-- `position` as a field each media element carries, so it is read and
-- validated, not inferred.
--
-- Media-count-per-format rules (text=0, photo=1, video=1, carousel
-- rejected) mirror packages/shared/src/feed.ts's already-approved,
-- already-shipped isValidMediaCountForFormat() — enforced client-side
-- there since before this task; this migration is what makes that rule
-- actually enforceable server-side too, since the old flat-parameter
-- signature made more than one media item structurally impossible and
-- server-side enforcement was never needed until now.

drop function public.create_post(text, text, text, integer, integer, uuid);

create function public.create_post(
  p_caption text default null,
  p_format text default 'text',
  p_media jsonb default '[]'::jsonb,
  p_id uuid default null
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

  insert into public.feed_items (id, kind, author_id, visibility)
  values (v_id, 'post', auth.uid(), 'network');

  insert into public.posts (id, author_id, format, caption)
  values (v_id, auth.uid(), p_format, nullif(trim(coalesce(p_caption, '')), ''));

  for v_item in select * from jsonb_array_elements(v_media)
  loop
    -- position: read and validated explicitly, never derived from
    -- array/loop order (see this migration's header comment).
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
    v_width := nullif(v_item ->> 'width', '')::int;
    v_height := nullif(v_item ->> 'height', '')::int;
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

    insert into public.post_media
      (post_id, author_id, position, media_type, storage_path, poster_path, width, height, duration_ms)
    values
      (v_id, auth.uid(), v_position, v_media_type, v_storage_path, v_poster_path, v_width, v_height, v_duration_ms);
  end loop;

  return v_id;
end;
$$;

grant execute on function public.create_post(text, text, jsonb, uuid) to authenticated;
revoke execute on function public.create_post(text, text, jsonb, uuid) from anon;
revoke execute on function public.create_post(text, text, jsonb, uuid) from public;
