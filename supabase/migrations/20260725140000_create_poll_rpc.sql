-- Zolop: Phase 10, Task 10.6 — create_poll RPC ("Owner tools", smallest
-- approved interpretation)
--
-- The roadmap's "10.6 Owner tools" bullet does not itself name create_poll
-- — this RPC is the proposed, explicitly-approved reading: the smallest
-- capability that makes poll ownership functionally usable, now that
-- everything it writes to already exists (polls: Task 10.1, poll_media:
-- Task 10.3). Task 10.1 deferred creation "to whichever future task first
-- makes poll creation functionally complete" without naming a task number
-- — this migration is that task by explicit approval, not by roadmap
-- mandate.
--
-- Deletion, retraction, editing, and any draft/launch/close lifecycle
-- state are explicitly out of scope here. Task 10.1's own completion note
-- already assigns lifecycle/status to Task 10.7 ("10.7 owns whatever it
-- needs, in its own migration") — this RPC creates a poll and nothing
-- else; feed_items.status starts and stays at its existing 'published'
-- default, the same default every other create_* RPC already relies on.
--
-- Structure mirrors create_post as closely as a poll's simpler shape
-- allows, including its p_id idempotent-retry guard (20260722150000):
-- SECURITY INVOKER (no elevation — polls/poll_media already grant INSERT
-- to authenticated directly from Tasks 10.1/10.3, matching create_post's
-- own non-elevated posture), auth.uid() as the sole author, no
-- p_community_id parameter (polls remain globally visible and decoupled
-- from community membership, per Phase 10 planning), no format/purpose
-- (polls have neither), no privileged reads anywhere in the body.
--
-- One deliberate adaptation from create_post's own idempotency guard:
-- create_post checks the `posts` table directly (author_id is duplicated
-- there). polls has no local author_id (Task 10.1's own design), so this
-- guard checks feed_items itself instead, scoped to (id, author_id,
-- kind = 'poll').

create function public.create_poll(
  p_question text,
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
  v_item jsonb;
  v_position int;
  v_seen_positions int[] := '{}';
  v_media_type text;
  v_storage_path text;
  v_poster_path text;
  v_width int;
  v_height int;
  v_duration_ms int;
  -- Must match packages/shared/src/feed.ts's MAX_VIDEO_DURATION_MS — see
  -- create_post's own migration comment on why this constant is
  -- duplicated by hand rather than imported.
  v_max_video_duration_ms constant int := 60000;
begin
  if jsonb_typeof(v_media) <> 'array' then
    raise exception 'p_media must be an array.';
  end if;

  -- Matches polls.question's own check constraint (1-120 chars) — enforced
  -- here too so a caller gets a friendly RPC-level error rather than a raw
  -- constraint-violation surfacing from the insert below.
  if p_question is null or char_length(trim(p_question)) < 1 or char_length(trim(p_question)) > 120 then
    raise exception 'A poll question must be between 1 and 120 characters.';
  end if;

  -- Validation-only pass — mirrors create_post's own two-pass shape
  -- exactly (see that migration's comment): nothing is inserted here, so
  -- the idempotency guard below is only ever reached once the entire
  -- request has already been proven valid.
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

    if v_media_type not in ('image', 'video') then
      raise exception 'Unsupported poll media type.';
    end if;

    if v_storage_path is null or char_length(trim(v_storage_path)) = 0 then
      raise exception 'Each media item needs a storage path.';
    end if;

    if v_media_type = 'video' then
      if v_duration_ms is null or v_duration_ms <= 0 then
        raise exception 'A video needs a positive duration.';
      end if;
      if v_duration_ms > v_max_video_duration_ms then
        raise exception 'Video exceeds the maximum allowed duration.';
      end if;
      if v_poster_path is null or char_length(trim(v_poster_path)) = 0 then
        raise exception 'A poll video needs a poster image.';
      end if;
    end if;
  end loop;

  -- Idempotency guard — same p_id-as-retry-key pattern as create_post
  -- (20260722150000), adapted to check feed_items directly since polls has
  -- no local author_id to check against. A same-id row owned by a
  -- different author is a genuine collision, not a legitimate retry, and
  -- falls through to the insert below, which then fails on the primary-key
  -- constraint exactly as create_post's own guard does.
  if p_id is not null and exists (
    select 1 from public.feed_items where id = p_id and author_id = auth.uid() and kind = 'poll'
  ) then
    return p_id;
  end if;

  insert into public.feed_items (id, kind, author_id, visibility)
  values (v_id, 'poll', auth.uid(), 'network');

  insert into public.polls (id, question)
  values (v_id, trim(p_question));

  for v_item in select * from jsonb_array_elements(v_media)
  loop
    v_position := (v_item ->> 'position')::int;
    v_media_type := v_item ->> 'media_type';
    v_storage_path := v_item ->> 'storage_path';
    v_poster_path := v_item ->> 'poster_path';
    v_width := nullif(v_item ->> 'width', '')::int;
    v_height := nullif(v_item ->> 'height', '')::int;
    v_duration_ms := nullif(v_item ->> 'duration_ms', '')::int;

    insert into public.poll_media
      (poll_id, position, media_type, storage_path, poster_path, width, height, duration_ms)
    values
      (v_id, v_position, v_media_type, v_storage_path, v_poster_path, v_width, v_height, v_duration_ms);
  end loop;

  return v_id;
end;
$$;

-- anon is auto-granted execute on any new function at creation time,
-- independent of any explicit grant — confirmed live during Task 9.5's own
-- verification. The explicit revoke below (not just from public) is
-- required, not defensive boilerplate.
revoke execute on function public.create_poll(text, jsonb, uuid) from public;
revoke execute on function public.create_poll(text, jsonb, uuid) from anon;
grant execute on function public.create_poll(text, jsonb, uuid) to authenticated;

comment on function public.create_poll is
  'Atomically creates a poll feed item plus its media rows (Task 10.6).
   SECURITY INVOKER — no elevation, relies entirely on polls/poll_media''s
   own existing RLS/grants from Tasks 10.1/10.3. No p_community_id (polls
   are globally visible, decoupled from community membership). No
   lifecycle/status handling — feed_items.status stays at its default
   ''published''; deletion/retraction/draft/launch/close state belong to
   Task 10.7, not here. Retains create_post''s p_id idempotency-guard
   shape, adapted to check feed_items directly (id, author_id, kind =
   ''poll'') since polls has no local author_id column to check against.';
