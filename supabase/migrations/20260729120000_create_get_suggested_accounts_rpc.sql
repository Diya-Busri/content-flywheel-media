-- Zolop: Phase 13, Task 13.3 — get_suggested_accounts
--
-- Replaces the client-side query feed-context.tsx currently runs
-- directly against profiles_public (any 10 non-private, non-self
-- profiles, no relevance, no exclusion of already-followed accounts) —
-- the client-side call itself is not removed by this migration, only
-- superseded when the mobile app is updated to call this RPC instead
-- (Task 13.3's own client-side half).
--
-- Mirrors get_opportunity_feed's weight tiers and additive philosophy,
-- diverging in what it measures, since a profile carries no goal/
-- obstacle/tag columns of its own — only that person's own authored
-- content does:
--   +2  shared community membership with the viewer (same weight, same
--       join shape as Task 13.1's own community-relevance term)
--   +3  candidate has authored (in the last 30 days) at least one
--       published feed_items row whose goal_category matches the
--       viewer's own active goal category
--   +2  same, for obstacle_tag_slugs / intent_slugs / skill_tags overlap
--       (one term each)
--   +1  same, for location_slug / language match (one term each)
-- No follow or recency term is ported over — "do I follow them" is
-- definitionally excluded by this function's own candidate filter, and
-- recency of their posts isn't the same signal as an item's own recency
-- in a feed. Every term is an EXISTS check ("has this person made
-- anything relevant"), never a count or a join that could multiply a
-- candidate's own row — this is what guarantees exactly one row per
-- candidate by construction, not merely by a safety-net GROUP BY (added
-- anyway, as belt-and-suspenders, matching this schema's own established
-- posture of defense in depth even when the primary guarantee already
-- holds).
--
-- Exclusions, all four: the caller (id <> auth.uid()); already-followed
-- accounts, both accepted AND pending (so someone already sent a request
-- to isn't re-suggested); blocked accounts in either direction
-- (is_blocked_pair); private accounts (is_private = false, carried
-- forward from the existing client query's own filter).
--
-- Tie-break after score: created_at desc (favouring more recently
-- created accounts, consistent with get_opportunity_feed's own
-- recency-favouring philosophy), then id asc as the final, guaranteed-
-- unique tiebreaker — profiles has no purpose-built seq column the way
-- feed_items/posts do, so id (a UUID, never colliding) plays that role
-- here instead.
--
-- returns setof profiles_public, matching search_users' own already-
-- established "setof profiles_public via named columns" convention
-- exactly — no new response shape, the same Profile the client already
-- renders today via SuggestedAccountRow.

create or replace function public.get_suggested_accounts(p_limit integer default 10)
returns setof profiles_public
language sql
stable
set search_path to 'public'
as $function$
  with viewer_goal_categories as (
    select distinct public.goal_type_category(goal_type_slug) as category
    from public.user_goals
    where user_id = auth.uid() and status = 'active' and goal_type_slug is not null
  ),
  viewer_obstacle_tags as (
    select tag_slug from public.user_obstacles
    where user_id = auth.uid() and status = 'open' and tag_slug is not null
  ),
  viewer_current_intent as (
    select intent_slug from public.user_intents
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
    select pr.id, pr.username, pr.display_name, pr.bio, pr.avatar_path, pr.is_private,
           pr.created_at, pr.banner_path, pr.brand_logo_path, pr.account_mode
    from public.profiles_public pr
    where pr.id <> auth.uid()
      and pr.is_private = false
      and not public.is_blocked_pair(auth.uid(), pr.id)
      and not exists (
        select 1 from public.follows f
        where f.follower_id = auth.uid()
          and f.followee_id = pr.id
          and f.status in ('accepted', 'pending')
      )
  ),
  scored as (
    select
      c.*,
      (
        (case when exists (
          select 1 from public.feed_items fi
          where fi.author_id = c.id and fi.status = 'published' and fi.community_id is not null
            and exists (
              select 1 from public.community_members cm
              where cm.community_id = fi.community_id and cm.user_id = auth.uid()
            )
        ) then 2 else 0 end)
        + (case when exists (
          select 1 from public.feed_items fi
          where fi.author_id = c.id and fi.status = 'published'
            and fi.created_at >= now() - interval '30 days'
            and fi.goal_category is not null
            and exists (select 1 from viewer_goal_categories vg where vg.category = fi.goal_category)
        ) then 3 else 0 end)
        + (case when exists (
          select 1 from public.feed_items fi
          where fi.author_id = c.id and fi.status = 'published'
            and fi.created_at >= now() - interval '30 days'
            and fi.obstacle_tag_slugs is not null
            and exists (select 1 from viewer_obstacle_tags vo where vo.tag_slug = any(fi.obstacle_tag_slugs))
        ) then 2 else 0 end)
        + (case when exists (
          select 1 from public.feed_items fi
          where fi.author_id = c.id and fi.status = 'published'
            and fi.created_at >= now() - interval '30 days'
            and fi.intent_slugs is not null
            and exists (select 1 from viewer_current_intent vi where vi.intent_slug = any(fi.intent_slugs))
        ) then 2 else 0 end)
        + (case when exists (
          select 1 from public.feed_items fi
          where fi.author_id = c.id and fi.status = 'published'
            and fi.created_at >= now() - interval '30 days'
            and fi.skill_tags is not null
            and exists (select 1 from viewer_skills vs where vs.key = any(fi.skill_tags))
        ) then 2 else 0 end)
        + (case when exists (
          select 1 from public.feed_items fi
          where fi.author_id = c.id and fi.status = 'published'
            and fi.created_at >= now() - interval '30 days'
            and fi.location_slug is not null
            and exists (select 1 from viewer_location vl where vl.value = fi.location_slug)
        ) then 1 else 0 end)
        + (case when exists (
          select 1 from public.feed_items fi
          where fi.author_id = c.id and fi.status = 'published'
            and fi.created_at >= now() - interval '30 days'
            and fi.language is not null
            and exists (select 1 from viewer_language vlang where vlang.value = fi.language)
        ) then 1 else 0 end)
      )::numeric as suggestion_score
    from candidates c
  )
  select id, username, display_name, bio, avatar_path, is_private, created_at, banner_path, brand_logo_path, account_mode
  from scored
  group by id, username, display_name, bio, avatar_path, is_private, created_at, banner_path, brand_logo_path, account_mode,
           suggestion_score
  order by suggestion_score desc, created_at desc, id asc
  limit p_limit;
$function$;

comment on function public.get_suggested_accounts is
  'Task 13.3 — relevance-scored account suggestions, superseding the
   unpersonalized client-side query feed-context.tsx currently runs.
   Mirrors get_opportunity_feed''s weight tiers (community +2, goal +3,
   obstacle/intent/skill +2 each, location/language +1 each), applied to
   whether the candidate has recently authored anything matching, not
   per-item. Excludes: the caller, already-followed (accepted or
   pending), blocked (either direction), and private accounts. Exactly
   one row per candidate by construction (every term is an EXISTS check,
   never a row-multiplying join). Tie-break: score desc, created_at desc,
   id asc.';

revoke all on function public.get_suggested_accounts(integer) from public, anon;
grant execute on function public.get_suggested_accounts(integer) to authenticated;
