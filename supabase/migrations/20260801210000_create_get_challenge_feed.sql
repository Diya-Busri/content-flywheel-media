-- Zolop: a challenge's log feed — get_challenge_feed
--
-- The progress updates logged against one challenge (progress_updates
-- tagged with challenge_id), for the challenge detail screen. A challenge is
-- a group sprint: its members join specifically to see each other's progress,
-- so this deliberately shows ALL members' logs, not just the ones the viewer
-- would see in their own follower-scoped feed. That means it must bypass the
-- normal per-update follower visibility — hence SECURITY DEFINER — and instead
-- enforce its own, narrower access rule:
--   * the caller must be a member of the challenge's community, and
--   * the caller and the log's author must not have blocked each other.
-- Membership + block-safety are the whole gate; the follower-visibility check
-- other feed RPCs apply is intentionally omitted here. The composer tells the
-- author their update is "Shared with the challenge" when logging, so this is
-- consented group sharing, not a silent override — and the update stays
-- follower-scoped everywhere else (home feed, profile), which still go through
-- feed_items_is_visible_to.
--
-- Single progress_update arm (challenge logs are only ever progress updates),
-- same RETURNS TABLE shape as get_profile_feed so the mobile mapper is reused.

create function public.get_challenge_feed(
  p_challenge_id uuid,
  p_cursor_seq bigint default null,
  p_limit int default 20
)
returns table (
  id uuid,
  kind text,
  author_id uuid,
  status text,
  visibility text,
  goal_category text,
  obstacle_tag_slugs text[],
  intent_slugs text[],
  skill_tags text[],
  location_slug text,
  language text,
  seq bigint,
  created_at timestamptz,
  updated_at timestamptz,
  author_username text,
  author_display_name text,
  author_avatar_path text,
  author_is_private boolean,
  payload jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  with candidates as (
    select
      fi.id, fi.kind, fi.author_id, fi.status, fi.visibility,
      fi.goal_category, fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language,
      fi.seq, fi.created_at, fi.updated_at,
      pr.username as author_username,
      pr.display_name as author_display_name,
      pr.avatar_path as author_avatar_path,
      pr.is_private as author_is_private,
      jsonb_build_object(
        'body', pu.body,
        'goal_label', pu.goal_label,
        'stage_from', pu.stage_from,
        'stage_to', pu.stage_to,
        'purpose', pu.purpose,
        'bookmarked', (fib.user_id is not null),
        'comment_count', (
          select count(*) from public.feed_item_comments fic
          where fic.feed_item_id = fi.id and fic.status = 'published'
        ),
        'media', coalesce(
          (
            select jsonb_agg(
              jsonb_build_object(
                'id', pum.id,
                'position', pum.position,
                'media_type', pum.media_type,
                'storage_path', pum.storage_path,
                'poster_path', pum.poster_path,
                'width', pum.width,
                'height', pum.height,
                'duration_ms', pum.duration_ms
              )
              order by pum.position
            )
            from public.progress_update_media pum
            where pum.progress_update_id = pu.id
          ),
          '[]'::jsonb
        )
      ) as payload
    from public.feed_items fi
    join public.progress_updates pu on pu.id = fi.id
    join public.challenges ch on ch.id = pu.challenge_id
    join public.profiles_public pr on pr.id = fi.author_id
    left join public.feed_item_bookmarks fib on fib.feed_item_id = fi.id and fib.user_id = auth.uid()
    where pu.challenge_id = p_challenge_id
      and fi.status = 'published'
      and public.is_community_member(ch.community_id, auth.uid())
      and not public.is_blocked_pair(auth.uid(), fi.author_id)
  )
  select
    id, kind, author_id, status, visibility, goal_category, obstacle_tag_slugs, intent_slugs,
    skill_tags, location_slug, language, seq, created_at, updated_at,
    author_username, author_display_name, author_avatar_path, author_is_private, payload
  from candidates
  where p_cursor_seq is null or seq < p_cursor_seq
  order by seq desc
  limit p_limit;
$$;

comment on function public.get_challenge_feed is
  'Progress updates logged against one challenge, newest first — the challenge
   detail feed. SECURITY DEFINER so all members'' logs show (a group sprint),
   not just the viewer''s follower-scoped subset; access is gated instead to
   community members who are not blocked with the author. Same RETURNS TABLE
   shape as get_profile_feed. Cursor on the last row''s seq.';

revoke execute on function public.get_challenge_feed(uuid, bigint, int) from public, anon;
grant execute on function public.get_challenge_feed(uuid, bigint, int) to authenticated;
