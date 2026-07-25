-- Zolop: Phase 13, Task 13.1 — extend get_opportunity_feed's scoring model
--
-- Two new additive terms, on top of the existing formula (goal +3,
-- obstacle/intent/skill +2 each, location/language +1 each, follow +1,
-- recency decay up to +1) — nothing existing is removed, reduced, or
-- restructured, and the interleaving/pagination/tie-break chain (kind_rank,
-- then page_rank via rank_score desc, created_at desc, seq desc) is
-- completely untouched:
--
-- 1. Community relevance (+2, Phase 9's signal): the candidate's own
--    community_id matches a community the viewer is currently a member
--    of. Weighted at the same tier as obstacle/intent/skill — a standing,
--    deliberate membership is comparably strong to the viewer's own
--    stated context, stronger than the passive location/language/follow
--    terms, below goal_category (the viewer's own core aspiration,
--    which nothing should outweigh).
--
-- 2. Unanswered open poll (+1, Phase 10's signal): the candidate is a
--    poll, still open (closed_at is null), and the viewer has not yet
--    responded to it. Serves Phase 10's own stated purpose directly —
--    nudging toward validation participation — rather than trying to
--    model "similar to what I've voted on," which the existing formula's
--    tag-matching character doesn't support. Weighted at the lower tier:
--    a UX nudge, not a deep personal-relevance signal.
--
-- Both terms are 0 for a viewer with no community membership and no
-- unanswered open polls, and 0 for every non-post/non-poll kind by
-- construction (community_id is null for every kind that doesn't set it;
-- the poll term's own kind = 'poll' guard excludes every other kind) —
-- this is what guarantees identical ordering to before this migration
-- for any candidate/viewer pair neither new term applies to.
--
-- community_id is threaded through every arm's own select list (a new
-- internal-only column, never added to the function's declared
-- RETURNS TABLE, which is unchanged) so the scoring CTE can read it —
-- the interleaved/final_order CTEs already use `s.*`/`i.*` and pick it up
-- automatically; only the very last, explicit SELECT (which the RETURNS
-- TABLE shape is checked against) matters for the signature, and it is
-- untouched.
--
-- Poll openness/response are read via direct correlated EXISTS
-- subqueries against polls/poll_responses keyed on c.id, rather than
-- threading two more internal columns through every arm — simpler, and
-- structurally safe: a non-poll candidate's id can never coincidentally
-- match a polls.id (poll ids are feed_items ids with kind = 'poll'), so
-- both subqueries naturally evaluate to false/true correctly without the
-- kind = 'poll' guard doing any load-bearing work beyond readability.
--
-- Body-only change: same 3-parameter signature, same RETURNS TABLE shape,
-- same STABLE/SQL/security-invoker-by-default posture, same grants (only
-- authenticated) — CREATE OR REPLACE suffices, no DROP FUNCTION needed.

create or replace function public.get_opportunity_feed(
  p_cursor_page_rank bigint default null,
  p_limit integer default 20,
  p_kinds text[] default null
)
returns table (
  id uuid, kind text, author_id uuid, status text, visibility text,
  goal_category text, obstacle_tag_slugs text[], intent_slugs text[], skill_tags text[],
  location_slug text, language text, seq bigint, created_at timestamptz, updated_at timestamptz,
  author_username text, author_display_name text, author_avatar_path text, author_is_private boolean,
  rank_score numeric, page_rank bigint, payload jsonb
)
language sql
stable
as $function$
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
    select value from public.user_memory where user_id = auth.uid() and category = 'language'
  ),
  candidates as (
    -- post arm.
    select
      fi.id, fi.kind, fi.author_id, fi.status, fi.visibility, fi.community_id,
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
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
      and (fi.community_id is null or not public.is_community_muted(fi.community_id, auth.uid()))

    union all

    -- progress_update arm.
    select
      fi.id, fi.kind, fi.author_id, fi.status, fi.visibility, fi.community_id,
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
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
      and (fi.community_id is null or not public.is_community_muted(fi.community_id, auth.uid()))

    union all

    -- recommendation arm.
    select
      fi.id, fi.kind, fi.author_id, fi.status, fi.visibility, fi.community_id,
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
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
      and (fi.community_id is null or not public.is_community_muted(fi.community_id, auth.uid()))

    union all

    -- opportunity arm.
    select
      fi.id, fi.kind, fi.author_id, fi.status, fi.visibility, fi.community_id,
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
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
      and (fi.community_id is null or not public.is_community_muted(fi.community_id, auth.uid()))

    union all

    -- help_request arm.
    select
      fi.id, fi.kind, fi.author_id, fi.status, fi.visibility, fi.community_id,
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
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
      and (fi.community_id is null or not public.is_community_muted(fi.community_id, auth.uid()))

    union all

    -- poll arm. closed_at added (Task 10.7) — content-oriented payload
    -- otherwise unchanged from Task 10.4.
    select
      fi.id, fi.kind, fi.author_id, fi.status, fi.visibility, fi.community_id,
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
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
      and (fi.community_id is null or not public.is_community_muted(fi.community_id, auth.uid()))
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
        + greatest(0, 1 - extract(epoch from (now() - c.created_at)) / (7 * 86400))
        -- Task 13.1 — community relevance (Phase 9's signal). Additive,
        -- 0 for any kind that never sets community_id.
        + (case when c.community_id is not null
            and exists (
              select 1 from public.community_members cm
              where cm.community_id = c.community_id and cm.user_id = auth.uid()
            )
          then 2 else 0 end)
        -- Task 13.1 — unanswered open poll (Phase 10's signal). Additive,
        -- 0 for every non-poll kind; a non-poll id can never match
        -- polls.id, so the kind guard is for readability, not correctness.
        + (case when c.kind = 'poll'
            and exists (select 1 from public.polls pl2 where pl2.id = c.id and pl2.closed_at is null)
            and not exists (select 1 from public.poll_responses pr2 where pr2.poll_id = c.id and pr2.user_id = auth.uid())
          then 1 else 0 end)
      )::numeric as rank_score
    from candidates c
    where p_kinds is null or c.kind = any(p_kinds)
  ),
  interleaved as (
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
$function$;

comment on function public.get_opportunity_feed is
  'Task 13.1 — scoring extended with two additive terms: community
   relevance (+2, viewer is a member of the candidate''s community) and
   unanswered open poll (+1, candidate is a poll still open that the
   viewer has not responded to). Both are 0 by construction for any
   candidate/viewer pair neither applies to, preserving identical
   ordering to the pre-Phase-13 formula in that case. Tie-break chain
   (kind_rank, then rank_score/created_at/seq) unchanged. Same signature,
   same grants as before this migration.';
