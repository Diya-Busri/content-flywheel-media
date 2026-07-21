-- Zolop: Phase 1 — basic search (people + feed content)
--
-- Deliberately simple: plain ILIKE substring match, ordered by
-- recency only (search_feed_items) or username (search_users) — no
-- pg_trgm/full-text extension is installed, and none is needed for
-- "search suitable for beta." No popularity or engagement signal
-- anywhere in either function.

-- search_users ---------------------------------------------------------
--
-- Reads directly from profiles_public, which is already a universal-read
-- projection (granted to anon AND authenticated, security_invoker=false —
-- see its own comment: "Public-safe projection of profiles"). Private
-- accounts are intentionally included here: their basic info is already
-- readable by anyone via that view today, and excluding them from search
-- would make a private account impossible to find and follow-request at
-- all. Their *content* stays fully gated by feed_items_is_visible_to(),
-- unaffected by this function.

create or replace function public.search_users(p_query text, p_limit int default 20)
returns setof public.profiles_public
language sql
stable
security invoker
set search_path = public
as $$
  select *
  from public.profiles_public
  where p_query is not null
    and char_length(trim(p_query)) > 0
    and (username ilike '%' || p_query || '%' or display_name ilike '%' || p_query || '%')
  order by username asc
  limit p_limit;
$$;

comment on function public.search_users is
  'Simple ILIKE match on username/display_name over profiles_public.
   Private accounts are included by design — see this migration''s header
   comment. No ranking beyond username order.';

grant execute on function public.search_users(text, int) to authenticated;
revoke execute on function public.search_users(text, int) from anon;
revoke execute on function public.search_users(text, int) from public;

-- search_feed_items ------------------------------------------------------
--
-- Same 3-arm union and the same feed_items_is_visible_to() gate as
-- get_opportunity_feed/get_profile_feed — a search result can never
-- surface an item the caller couldn't already see directly. Ordered by
-- created_at only (no scoring). First-page-only for MVP breadth — no
-- cursor parameter, matching "keep search simple."

create or replace function public.search_feed_items(p_query text, p_limit int default 20)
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
set search_path = public
as $$
  with candidates as (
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
      and p_query is not null and char_length(trim(p_query)) > 0
      and p.caption ilike '%' || p_query || '%'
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
      and p_query is not null and char_length(trim(p_query)) > 0
      and pu.body ilike '%' || p_query || '%'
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
      and p_query is not null and char_length(trim(p_query)) > 0
      and (r.title ilike '%' || p_query || '%' or r.reason ilike '%' || p_query || '%')
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language
      )
  )
  select
    id, kind, author_id, status, visibility, goal_category, obstacle_tag_slugs, intent_slugs,
    skill_tags, location_slug, language, seq, created_at, updated_at,
    author_username, author_display_name, author_avatar_path, author_is_private, payload
  from candidates
  where p_query is not null and char_length(trim(p_query)) > 0
  order by created_at desc
  limit p_limit;
$$;

comment on function public.search_feed_items is
  'Simple ILIKE match across post captions, progress update bodies, and
   recommendation titles/reasons, gated by the same feed_items_is_visible_to()
   predicate as every other feed query. Ordered by recency only — no
   ranking, no popularity or engagement signal. First page only.';

grant execute on function public.search_feed_items(text, int) to authenticated;
revoke execute on function public.search_feed_items(text, int) from anon;
revoke execute on function public.search_feed_items(text, int) from public;
