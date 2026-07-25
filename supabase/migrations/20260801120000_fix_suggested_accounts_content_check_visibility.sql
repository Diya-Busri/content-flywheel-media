-- Zolop: fix — get_suggested_accounts' new content-existence check was
-- silently RLS-gated
--
-- Caught by live verification of 20260801110000, not assumed correct
-- from a code read. get_suggested_accounts is `security invoker` (by
-- design — see its own original comment); its new `exists (select 1 from
-- feed_items fi where fi.author_id = pr.id and fi.status = 'published')`
-- check therefore ran subject to feed_items' own RLS SELECT policy
-- (feed_items_is_visible_to: self, accepted-follow, or discoverable +
-- tag-match only). A suggestion candidate is, by definition, someone the
-- viewer does NOT yet follow — so an ordinary 'network'-visibility post
-- (the default for regular posts) was invisible to the check, and the
-- new filter silently excluded almost every real, active candidate, not
-- just genuinely empty ones. Confirmed live: a candidate with one
-- published, ordinary post returned zero results before this fix.
--
-- The fix is narrowly scoped to the one check that was wrong — not a
-- blanket RLS bypass on this function, and the pre-existing scoring CTE
-- (which has always been implicitly RLS-gated the same way, matching its
-- own "does the candidate's *relevant* content look visible" framing) is
-- completely untouched, per the "reuse existing scoring unless a genuine
-- bug exists" instruction this whole change operates under.
--
-- author_has_published_content(uuid) is a new, minimal security definer
-- helper — same "safe aggregate exposure" pattern already established by
-- get_follow_counts (20260801100000): it returns only a boolean
-- (existence), never a row, a count, or any content — so it cannot be
-- used to enumerate anyone's actual posts, only to answer "has this
-- person ever posted anything, published, at all."

create or replace function public.author_has_published_content(p_author_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (
    select 1 from public.feed_items fi
    where fi.author_id = p_author_id and fi.status = 'published'
  );
$function$;

comment on function public.author_has_published_content is
  'Existence-only check ("has this profile ever published anything"),
   security definer specifically to bypass feed_items'' own visibility
   RLS for this one boolean question — callers never see which item(s),
   only whether at least one exists. Used by get_suggested_accounts'' own
   eligibility gate (20260801110000/20260801120000) so a suggestion
   candidate the viewer does not yet follow is not wrongly excluded just
   because their ordinary posts are not yet RLS-visible to the viewer.';

revoke all on function public.author_has_published_content(uuid) from public, anon;
grant execute on function public.author_has_published_content(uuid) to authenticated;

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
      -- Fixed in 20260801120000 — was a raw EXISTS against feed_items,
      -- silently RLS-gated to self/accepted-follow/discoverable+match
      -- only. Now an existence-only check, unaffected by the viewer's
      -- own relationship to the candidate.
      and public.author_has_published_content(pr.id)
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
   20260801110000, fixed in 20260801120000 to use an RLS-independent
   existence check) accounts with zero published feed_items — an
   existence-only eligibility gate via author_has_published_content(),
   never a popularity/engagement/count signal. Exactly one row per
   candidate by construction (every term is an EXISTS check, never a
   row-multiplying join). Tie-break: score desc, created_at desc, id asc.';

revoke all on function public.get_suggested_accounts(integer) from public, anon;
grant execute on function public.get_suggested_accounts(integer) to authenticated;
