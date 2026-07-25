-- Zolop: Phase 14 — offer arm in get_profile_feed
--
-- Found while preparing the shared-package/mobile side of Phase 14
-- (Task 14.8's own prep): when polls shipped, the poll CTE arm was added
-- to BOTH get_opportunity_feed and get_profile_feed in the same migration
-- (20260725130000_add_poll_arm_to_feed_rpcs.sql). For offers, only
-- get_opportunity_feed got the arm (20260730150000) — get_profile_feed
-- was never touched, so an offer (active or archived) is currently
-- invisible on its own author's profile. Without this, there is no way
-- to reach the archive/restore control or the per-offer analytics screen
-- (14.7/14.8), since there is nothing in the client to list them from.
-- User-approved as an implementation detail necessary to complete the
-- already-approved Phase 14 behaviour, not a scope expansion.
--
-- Design choice for this arm specifically: unlike get_opportunity_feed's
-- offer arm, this one does NOT filter on ofr.status = 'active'. It
-- follows the same precedent already established for polls in this same
-- function: close_poll's own comment states closing "does not affect the
-- poll's own visibility... remains exactly as visible as before" — only
-- a payload field (closed_at) changes. Offers' active/archived status is
-- structurally the same kind of thing (a dedicated lifecycle column, no
-- deletion), so this arm mirrors that: an archived offer remains exactly
-- as visible on the profile as before archiving (to the author, so they
-- can restore it; to any other visibility-eligible viewer, so profile
-- history is a stable, complete record) — status is added as a payload
-- field so the client can render an "Archived" treatment, the same way
-- PollCard already reads closed_at. This is a new sub-decision, made
-- because the original approved plan did not cover get_profile_feed at
-- all; if this default is wrong, it is a one-line WHERE clause to change
-- in a follow-up migration, not a redesign.
--
-- Also adds the feed_item_bookmarks left join + 'bookmarked' payload key
-- (matching every sibling arm in this function), for the same reason as
-- this phase's other fix (20260730180000) — Save reuses feed_item_
-- bookmarks unchanged per the approved architecture.
--
-- Note: offer_hides is NOT checked here. Hiding is a feed-delivery-only
-- exclusion (see offer_hides' own migration comment) — it suppresses an
-- offer from appearing in a *viewer's own* discovery surface, it does not
-- affect whether the offer exists or is visible on its author's profile
-- to other viewers. get_opportunity_feed's own hide-check is scoped to
-- auth.uid() as the viewer for exactly this reason; that same check would
-- be meaningless here since get_profile_feed's candidate set is scoped by
-- author, not by the viewer's own hide list against themselves.
--
-- Body-only change to get_profile_feed: same 3-parameter signature, same
-- RETURNS TABLE shape, same grants as before this migration. All other
-- arms unchanged.

create or replace function public.get_profile_feed(
  p_author_id uuid,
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
      and fi.author_id = p_author_id
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
      and (fi.community_id is null or not public.is_community_muted(fi.community_id, auth.uid()))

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
      and fi.author_id = p_author_id
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
      and (fi.community_id is null or not public.is_community_muted(fi.community_id, auth.uid()))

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
      and fi.author_id = p_author_id
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
      and (fi.community_id is null or not public.is_community_muted(fi.community_id, auth.uid()))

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
      and fi.author_id = p_author_id
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
      and (fi.community_id is null or not public.is_community_muted(fi.community_id, auth.uid()))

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
      and fi.author_id = p_author_id
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
      and (fi.community_id is null or not public.is_community_muted(fi.community_id, auth.uid()))

    union all

    -- poll arm.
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
      and fi.author_id = p_author_id
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
      and (fi.community_id is null or not public.is_community_muted(fi.community_id, auth.uid()))

    union all

    -- offer arm (new in this migration). Unlike get_opportunity_feed's
    -- offer arm, no ofr.status = 'active' filter and no offer_hides
    -- check — see this migration's own header comment for why. status
    -- is included in the payload so the client can distinguish active
    -- from archived, the same way closed_at distinguishes an open poll
    -- from a closed one above.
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
        'status', ofr.status,
        'bookmarked', (fib.user_id is not null)
      ) as payload
    from public.feed_items fi
    join public.offers ofr on ofr.id = fi.id
    join public.profiles_public pr on pr.id = fi.author_id
    left join public.feed_item_bookmarks fib on fib.feed_item_id = fi.id and fib.user_id = auth.uid()
    where fi.status = 'published'
      and fi.author_id = p_author_id
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category, fi.obstacle_tag_slugs,
        fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
      and (fi.community_id is null or not public.is_community_muted(fi.community_id, auth.uid()))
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

comment on function public.get_profile_feed is
  'One author''s content history, in strict reverse-chronological order —
   the profile-screen counterpart to get_opportunity_feed. Same arm-per-
   kind union and the same feed_items_is_visible_to() gate, plus the same
   mute-suppression clause (Task 9.6). Polls carry closed_at; offers
   (added 20260730190000) carry status (active/archived) the same way —
   neither field gates visibility here, both are payload-only, matching
   close_poll''s own precedent that closing/archiving does not remove an
   item from its author''s profile history. The offer arm deliberately
   does not check offer_hides (that is a per-viewer feed-delivery
   exclusion, meaningless against an author-scoped candidate set) and
   deliberately does not filter to active-only (unlike get_opportunity_
   feed''s own offer arm) so the author can find an archived offer here to
   restore it. No scoring or interleaving. Cursor on the last row''s seq;
   omit for the first page.';
