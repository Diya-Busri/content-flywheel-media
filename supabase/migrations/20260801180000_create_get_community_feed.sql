-- Zolop: community feed — get_community_feed
--
-- Posts already attach to a community (create_post's p_community_id, the
-- feed_items.community_id column from 20260724110000), but nothing read them
-- back, so a community's posts were invisible and its "New post" was a dead
-- end. This RPC is the community detail screen's feed: the posts belonging to
-- one community, reverse-chronological.
--
-- It is get_profile_feed's post arm with the candidate filter changed from
-- `fi.author_id = ...` to `fi.community_id = p_community_id`. Community content
-- is posts only (feed_items.community_id is non-null only for kind='post' — a
-- table constraint), so there is a single post arm, no per-kind union. Same
-- RETURNS TABLE shape as get_profile_feed, so the mobile feed-item mapper and
-- cursor pagination consume it unchanged.
--
-- Visibility: the same feed_items_is_visible_to() gate every feed RPC uses
-- (it already takes community_id), so a viewer only sees what they are allowed
-- to. Deliberately NO is_community_muted() clause: muting suppresses a
-- community from a viewer's own HOME feed, it does not hide the community when
-- they open it directly — exactly as get_profile_feed drops offer_hides for
-- its author-scoped candidate set. security invoker so RLS/auth.uid() resolve
-- as the caller.

create or replace function public.get_community_feed(
  p_community_id uuid,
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
security invoker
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
        'format', p.format,
        'caption', p.caption,
        'status', p.status,
        'purpose', p.purpose,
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
    where fi.community_id = p_community_id
      and fi.status = 'published'
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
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

comment on function public.get_community_feed is
  'Posts belonging to one community (feed_items.community_id), reverse-
   chronological by seq — the community detail screen''s feed. Single post arm
   (community content is posts only). Same RETURNS TABLE shape and
   feed_items_is_visible_to() gate as get_profile_feed; no is_community_muted
   clause, since muting only suppresses a community from a viewer''s home feed,
   not when they open it directly. Cursor on the last row''s seq; omit for the
   first page.';

revoke all on function public.get_community_feed(uuid, bigint, int) from public, anon;
grant execute on function public.get_community_feed(uuid, bigint, int) to authenticated;
