-- Zolop: Year 1 Phase 3 follow-up — make create_post's client-generated-id
-- retry pattern actually idempotent.
--
-- Body-only change (create or replace, not drop+create — same parameters,
-- same types, same order, same return type), so the existing grant
-- (authenticated: execute; anon/public: revoked) is preserved by Postgres
-- automatically and does not need to be reissued.
--
-- Problem: every RPC in this codebase that accepts a client-reserved p_id
-- (create_post, create_recommendation, create_progress_update) has always
-- had the same gap — if a client's request actually succeeds server-side
-- but the response is lost (dropped connection, app backgrounded mid-
-- response, etc.), a retry with the same p_id fails on the feed_items/
-- posts primary-key constraint even though nothing is actually wrong.
-- Task 3.5's resumable video-publish retry made this gap concretely
-- reachable in the UI for the first time, which is what surfaced it. This
-- migration fixes create_post only — the same gap in create_recommendation
-- and create_progress_update is explicitly out of scope here.
--
-- Fix: if a post with this exact (id, author_id) already exists, treat
-- this call as a retry of an already-completed request and return the
-- existing id instead of attempting to insert (and failing). Scoped to
-- author_id, not just id — a same-id row owned by a DIFFERENT author is a
-- genuine id collision or misuse, not a legitimate retry, and must still
-- raise (it falls through to the unchanged insert, which then fails on
-- the primary-key constraint exactly as before this migration).
--
-- Placement, per explicit review correction: the guard sits AFTER all
-- request validation (both the top-level format/media-count checks and
-- the per-item media validation) and immediately before the first insert
-- — not immediately after `begin`. This required splitting the per-item
-- loop into two passes: a validation-only pass (raises exactly as before,
-- writes nothing) followed by the idempotency guard, followed by the
-- insert pass (re-walks the same array, writes rows). A retry that reuses
-- an existing p_id but sends a malformed payload must still fail with the
-- normal validation error, never silently short-circuit to success —
-- this two-pass structure is what guarantees that.
--
-- Deliberate scope limitation: this treats the caller-supplied p_id as
-- the idempotency key. It does not compare p_caption/p_format/p_media
-- against the original call's payload — a "retry" that reused the same
-- id but sent genuinely different (but independently valid) content would
-- silently return the ORIGINAL post's id, not create a second post
-- reflecting the new content. This is the same posture as essentially
-- every simple idempotency-key implementation that doesn't also store and
-- compare a payload hash. It is safe in this codebase's actual usage
-- because every real caller (publishVideoPost's retry, the image-post
-- path) only ever retries with the exact same payload it originally
-- attempted — never a logically different post reusing an old id.

create or replace function public.create_post(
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

  -- Idempotency guard — reached only once the entire request (top-level
  -- and every media item) has already been proven valid. See this
  -- migration's header comment for the full rationale and its deliberate
  -- scope limitation.
  if p_id is not null and exists (
    select 1 from public.posts where id = p_id and author_id = auth.uid()
  ) then
    return p_id;
  end if;

  insert into public.feed_items (id, kind, author_id, visibility)
  values (v_id, 'post', auth.uid(), 'network');

  insert into public.posts (id, author_id, format, caption)
  values (v_id, auth.uid(), p_format, nullif(trim(coalesce(p_caption, '')), ''));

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
