-- Zolop: Task 4.2 — get_video_feed RPC
--
-- New sibling to get_opportunity_feed/get_profile_feed/search_feed_items,
-- following the same shape as get_profile_feed: reverse-chronological,
-- cursor-by-seq pagination (no ranking — see the Year 1 architecture
-- audit's Task 4.2 "known limitations" note on deferring tag-based
-- scoring for the dedicated video feed).
--
-- Single arm only (posts where format = 'video') — there is no video
-- variant of poll/opportunity/help_request/progress_update, so unlike the
-- three sibling RPCs above this has nothing to union. feed_items_is_
-- visible_to is reused completely unchanged (it takes no kind/format
-- parameter — visibility is format-agnostic by construction), and the
-- payload's jsonb_build_object is copied key-for-key, in the same order,
-- from get_opportunity_feed's own post arm, so feed-item-mapping.ts's
-- existing PostPayload type and mapRpcRowToFeedItem's 'post' case need no
-- changes to consume a row from this RPC.
--
-- p_limit is passed straight through to the SQL LIMIT clause with no
-- validation or clamping, exactly matching get_profile_feed/
-- get_opportunity_feed/search_feed_items (none of which validate p_limit
-- either) — LIMIT 0 returns no rows, LIMIT NULL returns every matching
-- row, and a negative limit raises Postgres' own "LIMIT must not be
-- negative" error, unhandled, the same as every sibling RPC today.
--
-- security invoker is PostgreSQL's default for a function with no
-- explicit SECURITY clause, and every function in this file (feed_items_
-- is_visible_to included) already relied on that default — declared
-- explicitly here so the intended security posture is visible directly in
-- the migration and audit record, not merely implied by omission.

create or replace function public.get_video_feed(
  p_cursor_seq bigint default null,
  p_limit integer default 20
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
security invoker
as $function$
  select
    fi.id, fi.kind, fi.author_id, fi.status, fi.visibility,
    fi.goal_category, fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language,
    fi.seq, fi.created_at, fi.updated_at,
    pr.username as author_username,
    pr.display_name as author_display_name,
    pr.avatar_path as author_avatar_path,
    pr.is_private as author_is_private,
    jsonb_build_object(
      'format', p.format,
      'caption', p.caption,
      'status', p.status,
      'like_count', p.like_count,
      'comment_count', (
        select count(*) from public.feed_item_comments fic
        where fic.feed_item_id = fi.id and fic.status = 'published'
      ),
      'bookmark_count', p.bookmark_count,
      'repost_count', p.repost_count,
      'share_count', p.share_count,
      'liked', (l.user_id is not null),
      'bookmarked', (b.user_id is not null),
      'media', coalesce(
        (
          select jsonb_agg(
            jsonb_build_object(
              'id', pm.id,
              'position', pm.position,
              'media_type', pm.media_type,
              'storage_path', pm.storage_path,
              'poster_path', pm.poster_path,
              'width', pm.width,
              'height', pm.height,
              'duration_ms', pm.duration_ms
            )
            order by pm.position
          )
          from public.post_media pm
          where pm.post_id = p.id
        ),
        '[]'::jsonb
      )
    ) as payload
  from public.feed_items fi
  join public.posts p on p.id = fi.id
  join public.profiles_public pr on pr.id = fi.author_id
  left join public.likes l on l.post_id = p.id and l.user_id = auth.uid()
  left join public.bookmarks b on b.post_id = p.id and b.user_id = auth.uid()
  where fi.status = 'published'
    and p.format = 'video'
    and public.feed_items_is_visible_to(
      fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
      fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language
    )
    and (p_cursor_seq is null or fi.seq < p_cursor_seq)
  order by fi.seq desc
  limit p_limit;
$function$;

comment on function public.get_video_feed is
  'Reverse-chronological, cursor-by-seq feed of format=video posts only.
   New sibling to get_opportunity_feed/get_profile_feed/search_feed_items
   (Task 4.2) — reuses feed_items_is_visible_to unchanged and returns the
   same payload shape as get_opportunity_feed''s post arm. Chronological
   only, no tag-based ranking (see the Year 1 architecture audit).';

revoke all on function public.get_video_feed(bigint, integer) from public;
revoke all on function public.get_video_feed(bigint, integer) from anon;
grant execute on function public.get_video_feed(bigint, integer) to authenticated;
