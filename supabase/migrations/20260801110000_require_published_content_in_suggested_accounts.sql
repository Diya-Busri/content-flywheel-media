-- Zolop: onboarding redesign follow-up — require published content in
-- get_suggested_accounts
--
-- Found during a quality review of the new onboarding Suggested Accounts
-- screen: the candidates CTE had no filter requiring a candidate to have
-- ever posted anything. On a small/young platform, once no candidate has
-- any content matching the viewer's goals/obstacles/intents/skills (the
-- common case early on), every candidate scores 0 and the tie-break
-- (created_at desc) takes over completely — surfacing the newest, often
-- completely empty accounts first, exactly the "list dominated by empty
-- profiles" failure mode this fixes.
--
-- The fix is a single existence check, not a ranking change: a candidate
-- must have at least one authored feed_items row with status='published'
-- (the same visibility predicate the scoring CTE below it already uses,
-- and the same one every other feed-reading RPC in this schema filters
-- on). This is deliberately NOT a popularity signal — no count, no
-- engagement, no recency-of-activity term, no follower/like number.
-- A candidate with exactly one published post and a candidate with a
-- hundred are equally eligible; this only decides eligibility, never
-- ordering. The existing scoring weights and
-- `order by suggestion_score desc, created_at desc, id asc` tie-break are
-- completely untouched.
--
-- Body-only change: same signature, same RETURNS TABLE shape, same
-- grants. This RPC's only live caller today is the new onboarding screen
-- (discovery_v2, which would route feed-context.tsx's own empty-Home-feed
-- fallback through this same function, defaults off) — minimal blast
-- radius.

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
      -- New in this migration: existence-only eligibility gate, not a
      -- ranking term. Excludes accounts with zero published content —
      -- drafts, soft-deleted (status <> 'published'), or genuinely
      -- never-posted profiles all fail this check identically.
      and exists (
        select 1 from public.feed_items fi
        where fi.author_id = pr.id and fi.status = 'published'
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
   pending), blocked (either direction), private accounts, and (as of
   20260801110000) accounts with zero published feed_items — an
   existence-only eligibility gate, never a popularity/engagement/count
   signal. Exactly one row per candidate by construction (every term is
   an EXISTS check, never a row-multiplying join). Tie-break: score desc,
   created_at desc, id asc.';

revoke all on function public.get_suggested_accounts(integer) from public, anon;
grant execute on function public.get_suggested_accounts(integer) to authenticated;
