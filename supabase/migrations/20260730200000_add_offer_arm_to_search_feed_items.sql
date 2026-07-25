-- Zolop: Phase 14 — offer arm in search_feed_items
--
-- Same category of gap as 20260730190000 (get_profile_feed): when polls
-- shipped, the poll arm was added to ALL THREE feed RPCs in one migration
-- (get_opportunity_feed, get_profile_feed, AND search_feed_items — see
-- 20260725150000_add_poll_closed_state.sql, which touches all three).
-- Offers only ever got get_opportunity_feed's arm. Without this, an
-- offer's title/description can never be found via search, unlike every
-- other listing kind. User approved fixing get_profile_feed under the
-- general framing "following the existing pattern used for other feed
-- item kinds... implementation details necessary to complete the already
-- approved Phase 14 behaviour" — this is the same gap, same pattern,
-- same reasoning, so it's fixed here under that same approval rather
-- than raised as a separate question.
--
-- Filters to ofr.status = 'active' (matching get_opportunity_feed's own
-- offer arm — an archived/withdrawn offer shouldn't surface in general
-- discovery any more than it should feed-deliver). Deliberately does
-- NOT check offer_hides, mirroring this function's own already-
-- established mute-suppression exemption (see the existing poll arm's
-- comment below: "No mute-suppression clause, matching this function's
-- own already-established exemption") — a hide is a passive feed-
-- delivery preference, not a signal that should block an explicit,
-- deliberate search for that exact item, the same reasoning that
-- already exempts search from community mutes.
--
-- Body-only change: same 2-parameter signature, same RETURNS TABLE
-- shape, same grants. Every other arm unchanged.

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
    where fi.status = 'published'
      and p_query is not null and char_length(trim(p_query)) > 0
      and p.caption ilike '%' || p_query || '%'
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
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
    join public.profiles_public pr on pr.id = fi.author_id
    left join public.feed_item_bookmarks fib on fib.feed_item_id = fi.id and fib.user_id = auth.uid()
    where fi.status = 'published'
      and p_query is not null and char_length(trim(p_query)) > 0
      and pu.body ilike '%' || p_query || '%'
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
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
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )

    union all

    -- opportunity arm.
    select
      fi.id, fi.kind, fi.author_id, fi.status, fi.visibility,
      fi.goal_category, fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language,
      fi.seq, fi.created_at, fi.updated_at,
      pr.username as author_username,
      pr.display_name as author_display_name,
      pr.avatar_path as author_avatar_path,
      pr.is_private as author_is_private,
      jsonb_build_object(
        'title', o.title,
        'description', o.description,
        'link_url', o.link_url,
        'bookmarked', (fib.user_id is not null),
        'comment_count', (
          select count(*) from public.feed_item_comments fic
          where fic.feed_item_id = fi.id and fic.status = 'published'
        )
      ) as payload
    from public.feed_items fi
    join public.opportunities o on o.id = fi.id
    join public.profiles_public pr on pr.id = fi.author_id
    left join public.feed_item_bookmarks fib on fib.feed_item_id = fi.id and fib.user_id = auth.uid()
    where fi.status = 'published'
      and p_query is not null and char_length(trim(p_query)) > 0
      and (o.title ilike '%' || p_query || '%' or o.description ilike '%' || p_query || '%')
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )

    union all

    -- help_request arm.
    select
      fi.id, fi.kind, fi.author_id, fi.status, fi.visibility,
      fi.goal_category, fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language,
      fi.seq, fi.created_at, fi.updated_at,
      pr.username as author_username,
      pr.display_name as author_display_name,
      pr.avatar_path as author_avatar_path,
      pr.is_private as author_is_private,
      jsonb_build_object(
        'title', h.title,
        'description', h.description,
        'link_url', h.link_url,
        'bookmarked', (fib.user_id is not null),
        'comment_count', (
          select count(*) from public.feed_item_comments fic
          where fic.feed_item_id = fi.id and fic.status = 'published'
        )
      ) as payload
    from public.feed_items fi
    join public.help_requests h on h.id = fi.id
    join public.profiles_public pr on pr.id = fi.author_id
    left join public.feed_item_bookmarks fib on fib.feed_item_id = fi.id and fib.user_id = auth.uid()
    where fi.status = 'published'
      and p_query is not null and char_length(trim(p_query)) > 0
      and (h.title ilike '%' || p_query || '%' or h.description ilike '%' || p_query || '%')
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )

    union all

    -- poll arm. No mute-suppression clause, matching this function's own
    -- already-established exemption (Task 9.6) — unchanged from Task 10.4.
    select
      fi.id, fi.kind, fi.author_id, fi.status, fi.visibility,
      fi.goal_category, fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language,
      fi.seq, fi.created_at, fi.updated_at,
      pr.username as author_username,
      pr.display_name as author_display_name,
      pr.avatar_path as author_avatar_path,
      pr.is_private as author_is_private,
      jsonb_build_object(
        'question', pl.question,
        'closed_at', pl.closed_at,
        'comment_count', (
          select count(*) from public.feed_item_comments fic
          where fic.feed_item_id = fi.id and fic.status = 'published'
        ),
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
            from public.poll_media pm
            where pm.poll_id = fi.id
          ),
          '[]'::jsonb
        )
      ) as payload
    from public.feed_items fi
    join public.polls pl on pl.id = fi.id
    join public.profiles_public pr on pr.id = fi.author_id
    where fi.status = 'published'
      and p_query is not null and char_length(trim(p_query)) > 0
      and pl.question ilike '%' || p_query || '%'
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )

    union all

    -- offer arm (new in this migration). Active-only, matching get_
    -- opportunity_feed's own offer arm (an archived offer shouldn't
    -- surface in general discovery). No offer_hides check — mirrors
    -- this function's own pre-existing mute-suppression exemption above:
    -- an explicit search is not passive feed delivery, so a per-viewer
    -- "not interested" hide signal doesn't suppress it here.
    select
      fi.id, fi.kind, fi.author_id, fi.status, fi.visibility,
      fi.goal_category, fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language,
      fi.seq, fi.created_at, fi.updated_at,
      pr.username as author_username,
      pr.display_name as author_display_name,
      pr.avatar_path as author_avatar_path,
      pr.is_private as author_is_private,
      jsonb_build_object(
        'title', ofr.title,
        'description', ofr.description,
        'bookmarked', (fib.user_id is not null)
      ) as payload
    from public.feed_items fi
    join public.offers ofr on ofr.id = fi.id
    join public.profiles_public pr on pr.id = fi.author_id
    left join public.feed_item_bookmarks fib on fib.feed_item_id = fi.id and fib.user_id = auth.uid()
    where fi.status = 'published'
      and ofr.status = 'active'
      and p_query is not null and char_length(trim(p_query)) > 0
      and (ofr.title ilike '%' || p_query || '%' or ofr.description ilike '%' || p_query || '%')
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
  where p_query is not null and char_length(trim(p_query)) > 0
  order by created_at desc
  limit p_limit;
$$;

comment on function public.search_feed_items is
  'Simple ILIKE match across post captions, progress update bodies,
   recommendation titles/reasons, opportunity/help_request/offer titles/
   descriptions, and poll questions. Offer arm added 20260730200000 —
   active-only (matching get_opportunity_feed''s own offer arm), no
   offer_hides check (matching this function''s own pre-existing mute-
   suppression exemption: an explicit search is not passive feed
   delivery). Gated by the same feed_items_is_visible_to() predicate as
   every other feed query. Ordered by recency only — no ranking, no
   popularity or engagement signal. First page only.';
