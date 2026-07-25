-- Zolop: Phase 9, Task 9.6 — community mute (feed suppression only)
--
-- Adds a per-membership mute preference: a muted community's posts are
-- suppressed from passive feed delivery, nothing else. Muting is not
-- leaving — membership, role, and ownership are all untouched by every
-- statement in this migration. feed_items_is_visible_to is not modified
-- and is not even referenced here: visibility (can this row be read at
-- all) and mute (should this row passively surface in a feed) are
-- different questions, the same distinction get_home_feed's own narrower
-- filter already draws against post_is_visible_to. A muted community's
-- content therefore stays fully reachable via search, direct comment
-- reads, and reporting — only get_opportunity_feed, get_video_feed, and
-- get_profile_feed (the three approved passive feed-delivery queries)
-- gain the new filter.
--
-- Storage: one nullable column on the existing community_members row,
-- not a new table — mute is an attribute of the membership relationship,
-- not an independent entity (the same reasoning already applied to
-- role). No new index: is_community_muted's lookup is answered by the
-- table's existing (community_id, user_id) primary key, identical in
-- shape to is_community_member's own lookup. Because leave_community
-- deletes the community_members row outright, muted_at is deleted with
-- it — mute state does not survive a leave/rejoin cycle by construction,
-- no extra code required.

alter table public.community_members
  add column muted_at timestamptz null;

comment on column public.community_members.muted_at is
  'Null = unmuted (the default). Non-null = muted since that instant.
   Feed-suppression preference only (Task 9.6) — never read by
   feed_items_is_visible_to or any RLS policy, and never affects
   membership, role, or ownership. Deleted along with its row on
   leave_community; a rejoin always starts unmuted.';

-- is_community_muted -----------------------------------------------------
--
-- Deliberately independent of is_community_member (different question:
-- "is this community muted for this user", not "is this user a member").
-- SECURITY INVOKER, unlike is_community_member — this function is never
-- called from inside community_members' own RLS policy (the recursion
-- hazard that forced is_community_member to be DEFINER), only from the
-- three feed RPCs' query bodies, so no elevation is needed. Its internal
-- read of community_members runs as the calling user, correctly gated by
-- that table's own member-only SELECT policy: a real member's own row is
-- visible to them (is_community_member confirms their membership), and a
-- non-member has no row to find regardless of RLS.

create function public.is_community_muted(p_community_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security invoker
as $$
  select exists (
    select 1 from public.community_members
    where community_id = p_community_id
      and user_id = p_user_id
      and muted_at is not null
  );
$$;

comment on function public.is_community_muted is
  'True if p_user_id currently has p_community_id muted. Feed-suppression
   signal only (Task 9.6) — not a visibility check, not called by
   feed_items_is_visible_to or any RLS policy. SECURITY INVOKER: no
   recursion risk here (unlike is_community_member), so no elevation is
   needed — the caller''s own read of community_members is already
   correctly scoped by that table''s existing RLS policy.';

revoke execute on function public.is_community_muted(uuid, uuid) from public, anon;
grant execute on function public.is_community_muted(uuid, uuid) to authenticated;

-- set_community_mute -------------------------------------------------------
--
-- The only write path to muted_at — community_members has zero direct
-- write grant to authenticated (Task 9.2's zero-grant design), so, same
-- as _create_membership, this needs its own SECURITY DEFINER RPC. A
-- single boolean-parameterized toggle rather than two verbs (mute_
-- community/unmute_community): unlike join/leave, mute and unmute share
-- identical preconditions (must be a member) with no asymmetric business
-- rule to justify separate names. Acts only on auth.uid() — no caller-
-- supplied user id, so there is no path to mute on another user's
-- behalf. A non-member's call is a safe no-op (0 rows affected, no
-- exception), matching leave_community's own non-member precedent —
-- there is nothing to mute if you aren't a member, and muting doesn't
-- create membership.

create function public.set_community_mute(p_community_id uuid, p_muted boolean)
returns void
language sql
security definer
set search_path = public
as $$
  update public.community_members
  set muted_at = case when p_muted then now() else null end
  where community_id = p_community_id
    and user_id = auth.uid();
$$;

comment on function public.set_community_mute is
  'Sets or clears the caller''s own mute preference for p_community_id
   (Task 9.6). Idempotent in both directions; a safe no-op if the caller
   is not a member. Never touches role or owner_id — muting does not
   affect membership or ownership. The only write path to
   community_members.muted_at; the table itself grants authenticated no
   direct write access.';

revoke execute on function public.set_community_mute(uuid, boolean) from public, anon;
grant execute on function public.set_community_mute(uuid, boolean) to authenticated;

-- get_opportunity_feed ------------------------------------------------------
-- Body unchanged except each of the five candidate arms gains a trailing
-- mute-suppression clause, applied uniformly across all five kinds even
-- though community_id is only ever non-null for the post arm today (the
-- same future-proofing Task 9.5 already applied to the community_id
-- argument itself). Filtered inside the candidates CTE, before the
-- scored CTE ever runs — ranking logic is untouched, muted rows simply
-- never reach it.

create or replace function public.get_opportunity_feed(
  p_cursor_page_rank bigint default null,
  p_limit int default 20,
  p_kinds text[] default null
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
$$;

comment on function public.get_opportunity_feed is
  'Paginated, polymorphic Opportunity Feed: self + accepted-follow content
   of any kind, plus discoverable items from outside the network that
   clear the relevance gate in feed_items_is_visible_to, minus any post
   from a community the caller has muted (Task 9.6 — feed-suppression
   only, filtered before scoring, never a visibility change). Ordered by a
   deterministic score (goal/obstacle/intent/skill/location/language match
   + a small follow bonus + bounded recency — never engagement counts),
   interleaved per-kind for diversity. Pass the last row''s page_rank as
   the next page''s p_cursor_page_rank; omit it for the first page.
   p_kinds optionally restricts the result to specific feed_items.kind
   values (Task 9.8) — omit or pass null for today''s unfiltered
   behavior. All future ranking/recommendation logic lives inside this
   function body, the same property get_home_feed already has.';

-- get_profile_feed ------------------------------------------------------------
-- Body unchanged except each of the five candidate arms gains the same
-- trailing mute-suppression clause as get_opportunity_feed.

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
   mute-suppression clause (Task 9.6) — approved as passive feed delivery,
   unlike search_feed_items. No scoring or interleaving. Cursor on the
   last row''s seq; omit for the first page.';

-- get_video_feed --------------------------------------------------------------
-- Body unchanged except its one arm gains the same trailing mute-
-- suppression clause.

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
      fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
    )
    and (fi.community_id is null or not public.is_community_muted(fi.community_id, auth.uid()))
    and (p_cursor_seq is null or fi.seq < p_cursor_seq)
  order by fi.seq desc
  limit p_limit;
$function$;

comment on function public.get_video_feed is
  'Reverse-chronological, cursor-by-seq feed of format=video posts only.
   Reuses feed_items_is_visible_to (Task 4.2 sibling of
   get_opportunity_feed/get_profile_feed/search_feed_items), plus the same
   mute-suppression clause as its siblings (Task 9.6). Chronological only,
   no tag-based ranking (see the Year 1 architecture audit).';
