-- Zolop: Opportunity Feed — add the recommendation arm to candidates
--
-- create or replace on the same function, adding one more feed_items-
-- joined arm to the candidates CTE — exactly what "a new kind adds one
-- more arm" means in practice. Nothing else in the function (the viewer_*
-- CTEs, scored/interleaved/final_order, the page_rank cursor mechanism)
-- changes shape at all. This is also the first arm whose rows can actually
-- carry visibility='discoverable' from creation, exercising the
-- discoverable-tier branch of feed_items_is_visible_to() for the first
-- time with real data.

create or replace function public.get_opportunity_feed(
  p_cursor_page_rank bigint default null,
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
  rank_score numeric,
  page_rank bigint,
  payload jsonb
)
language sql
stable
security invoker
as $$
  with viewer_goal_categories as (
    select distinct public.goal_type_category(goal_type_slug) as category
    from public.user_goals
    where user_id = auth.uid() and status = 'active' and goal_type_slug is not null
  ),
  viewer_obstacle_tags as (
    select tag_slug
    from public.user_obstacles
    where user_id = auth.uid() and status = 'open' and tag_slug is not null
  ),
  viewer_current_intent as (
    select intent_slug
    from public.user_intents
    where user_id = auth.uid()
      and intent_slug is not null
      and seq = (select max(seq) from public.user_intents where user_id = auth.uid())
  ),
  viewer_skills as (
    select key from public.user_memory where user_id = auth.uid() and category = 'skill'
  ),
  viewer_location as (
    select value from public.user_memory where user_id = auth.uid() and category = 'location_preference'
  ),
  viewer_language as (
    -- 'language' is not yet a valid user_memory category — see
    -- feed_items_is_visible_to's comment; this returns no rows until a
    -- later migration adds it, which is the correct default.
    select value from public.user_memory where user_id = auth.uid() and category = 'language'
  ),
  candidates as (
    -- post arm.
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
        -- posts' own status, distinct from feed_items.status above (which
        -- additionally allows 'flagged') — the client's FeedPost.status
        -- should reflect the real posts row, not be inferred from the
        -- broader envelope value.
        'status', p.status,
        'like_count', p.like_count,
        'comment_count', p.comment_count,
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
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language
      )

    union all

    -- progress_update arm.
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
    join public.profiles_public pr on pr.id = fi.author_id
    left join public.feed_item_bookmarks fib on fib.feed_item_id = fi.id and fib.user_id = auth.uid()
    where fi.status = 'published'
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language
      )

    union all

    -- recommendation arm.
    select
      fi.id, fi.kind, fi.author_id, fi.status, fi.visibility,
      fi.goal_category, fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language,
      fi.seq, fi.created_at, fi.updated_at,
      pr.username as author_username,
      pr.display_name as author_display_name,
      pr.avatar_path as author_avatar_path,
      pr.is_private as author_is_private,
      jsonb_build_object(
        'title', r.title,
        'reason', r.reason,
        'link_url', r.link_url,
        'bookmarked', (fib.user_id is not null),
        'comment_count', (
          select count(*) from public.feed_item_comments fic
          where fic.feed_item_id = fi.id and fic.status = 'published'
        ),
        'image', case
          when r.image_path is not null then
            jsonb_build_object('storage_path', r.image_path, 'width', r.image_width, 'height', r.image_height)
          else null
        end
      ) as payload
    from public.feed_items fi
    join public.recommendations r on r.id = fi.id
    join public.profiles_public pr on pr.id = fi.author_id
    left join public.feed_item_bookmarks fib on fib.feed_item_id = fi.id and fib.user_id = auth.uid()
    where fi.status = 'published'
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language
      )
  ),
  scored as (
    select
      c.*,
      (
        (case when c.goal_category is not null
          and exists (select 1 from viewer_goal_categories vg where vg.category = c.goal_category)
          then 3 else 0 end)
        + (case when c.obstacle_tag_slugs is not null
          and exists (select 1 from viewer_obstacle_tags vo where vo.tag_slug = any(c.obstacle_tag_slugs))
          then 2 else 0 end)
        + (case when c.intent_slugs is not null
          and exists (select 1 from viewer_current_intent vi where vi.intent_slug = any(c.intent_slugs))
          then 2 else 0 end)
        + (case when c.skill_tags is not null
          and exists (select 1 from viewer_skills vs where vs.key = any(c.skill_tags))
          then 2 else 0 end)
        + (case when c.location_slug is not null
          and exists (select 1 from viewer_location vl where vl.value = c.location_slug)
          then 1 else 0 end)
        + (case when c.language is not null
          and exists (select 1 from viewer_language vlang where vlang.value = c.language)
          then 1 else 0 end)
        + (case when exists (
            select 1 from public.follows f
            where f.follower_id = auth.uid() and f.followee_id = c.author_id and f.status = 'accepted'
          ) then 1 else 0 end)
        -- Bounded recency: linear decay to 0 over 7 days. A well-matched
        -- item several days old can still outrank a fresh zero-match one —
        -- the explicit move away from pure reverse-chronological ordering.
        -- No engagement counts (likes/shares/comments/bookmarks) appear
        -- anywhere in this formula for any kind, recommendation included.
        + greatest(0, 1 - extract(epoch from (now() - c.created_at)) / (7 * 86400))
      )::numeric as rank_score
    from candidates c
  ),
  interleaved as (
    -- Per-kind diversity: rank each kind's own candidates by score first,
    -- so the final order below takes the top-ranked item of each kind,
    -- then the 2nd-ranked of each kind, etc. — a page is never all one
    -- kind even if one kind locally scores higher.
    select
      s.*,
      row_number() over (
        partition by s.kind
        order by s.rank_score desc, s.created_at desc, s.seq desc
      ) as kind_rank
    from scored s
  ),
  final_order as (
    select
      i.*,
      row_number() over (
        order by i.kind_rank asc, i.rank_score desc, i.created_at desc, i.seq desc
      ) as page_rank
    from interleaved i
  )
  select
    id, kind, author_id, status, visibility, goal_category, obstacle_tag_slugs, intent_slugs,
    skill_tags, location_slug, language, seq, created_at, updated_at,
    author_username, author_display_name, author_avatar_path, author_is_private,
    rank_score, page_rank, payload
  from final_order
  where p_cursor_page_rank is null or page_rank > p_cursor_page_rank
  order by page_rank asc
  limit p_limit;
$$;

comment on function public.get_opportunity_feed is
  'Paginated, polymorphic Opportunity Feed: self + accepted-follow content
   of any kind, plus discoverable items from outside the network that
   clear the relevance gate in feed_items_is_visible_to. Ordered by a
   deterministic score (goal/obstacle/intent/skill/location/language match
   + a small follow bonus + bounded recency — never engagement counts),
   interleaved per-kind for diversity. Pass the last row''s page_rank as
   the next page''s p_cursor_page_rank; omit it for the first page. All
   future ranking/recommendation logic lives inside this function body,
   the same property get_home_feed already has.';

-- Grant/revoke state is unchanged by this migration — get_opportunity_feed
-- was already correctly authenticated-only (anon revoked in
-- 20260719140300_revoke_anon_default_privilege_grants.sql) before this
-- create or replace; re-issuing the function body does not reset grants.
