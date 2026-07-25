-- Zolop: fix get_home_feed's stale comment_count reference
--
-- get_home_feed still read comment_count off posts.comment_count, a
-- denormalized column dropped by 20260720160000_retire_legacy_comments.sql.
-- 20260720160100_unify_comment_count_in_feed_rpcs.sql brought
-- get_opportunity_feed/get_profile_feed/search_feed_items to compute it
-- live against feed_item_comments but did not include get_home_feed (see
-- that migration's own header comment, which names only the three
-- functions it updated). This brings get_home_feed to the same
-- expression. Nothing else changes: same params, same return columns and
-- types, same ordering, same visibility predicate, same media payload,
-- same security mode — a byte-for-byte diff against the prior body would
-- show exactly one changed expression.
--
-- get_home_feed currently has no caller in the app — Task 9.9 repointed
-- the mobile Home feed at get_opportunity_feed (already fixed by the
-- unify migration above) with a kind filter instead. This fix is for
-- correctness and future safety, not a live incident.

create or replace function public.get_home_feed(
  p_cursor_created_at timestamptz default null,
  p_cursor_seq bigint default null,
  p_limit int default 20
)
returns table (
  id uuid,
  author_id uuid,
  format text,
  caption text,
  status text,
  like_count integer,
  comment_count integer,
  bookmark_count integer,
  repost_count integer,
  share_count integer,
  seq bigint,
  created_at timestamptz,
  updated_at timestamptz,
  author_username text,
  author_display_name text,
  author_avatar_path text,
  author_is_private boolean,
  liked boolean,
  bookmarked boolean,
  media jsonb
)
language sql
stable
security invoker
as $$
  select
    p.id, p.author_id, p.format, p.caption, p.status,
    p.like_count,
    (
      select count(*) from public.feed_item_comments fic
      where fic.feed_item_id = p.id and fic.status = 'published'
    )::integer as comment_count,
    p.bookmark_count, p.repost_count, p.share_count,
    p.seq, p.created_at, p.updated_at,
    pr.username, pr.display_name, pr.avatar_path, pr.is_private,
    (l.user_id is not null) as liked,
    (b.user_id is not null) as bookmarked,
    -- Aggregated here rather than joined row-per-media-item, since a post
    -- returns as exactly one feed row regardless of carousel length.
    coalesce(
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
    ) as media
  from public.posts p
  join public.profiles_public pr on pr.id = p.author_id
  left join public.likes l on l.post_id = p.id and l.user_id = auth.uid()
  left join public.bookmarks b on b.post_id = p.id and b.user_id = auth.uid()
  where p.status = 'published'
    -- Home-feed membership is a strict subset of post_is_visible_to's
    -- row-level readability: self OR accepted-follow ONLY. A public
    -- stranger's post is readable if linked directly (post_is_visible_to
    -- would allow it) but must never appear in the home feed itself —
    -- hence this narrower check instead of reusing post_is_visible_to
    -- here.
    and (
      p.author_id = auth.uid()
      or exists (
        select 1 from public.follows f
        where f.follower_id = auth.uid() and f.followee_id = p.author_id and f.status = 'accepted'
      )
    )
    and (
      p_cursor_created_at is null
      or (p.created_at, p.seq) < (p_cursor_created_at, p_cursor_seq)
    )
  order by p.created_at desc, p.seq desc
  limit p_limit;
$$;

comment on function public.get_home_feed is
  'Paginated home feed: self + accepted-follow posts only, newest first,
   joined with the author''s public profile fields and the caller''s own
   liked/bookmarked state. Pass the last row''s created_at/seq as the next
   page''s cursor; omit both for the first page.';
