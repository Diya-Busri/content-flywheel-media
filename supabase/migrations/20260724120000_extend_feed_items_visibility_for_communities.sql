-- Zolop: Phase 9, Task 9.5 — extend feed_items_is_visible_to for
-- community-scoped posts
--
-- feed_items_is_visible_to remains the single canonical read-visibility
-- authority (no second implementation introduced). It gains one new
-- parameter, p_community_id, and one new branch: a community post
-- (community_id is not null) is visible only to the author or a current
-- member of that community — not to followers who haven't joined, and not
-- via the discoverable/relevance-tag tier, which is deliberately gated off
-- for community posts entirely (Option B from Task 9.5 planning). An
-- ordinary post (community_id null) falls through to the existing
-- self/follow/discoverable logic completely unchanged, byte-for-byte.
--
-- Evaluation order, matching the approved plan: blocked-pair check first
-- and absolute (unchanged position — shared community membership never
-- overrides a block), then self, then the community-vs-personal branch
-- split. is_community_member (Task 9.2) is reused as-is; no new privilege
-- model, no new index — its own composite primary key on
-- community_members(community_id, user_id) already answers this
-- function's lookup as an exact point match.
--
-- Signature change forces DROP + CREATE (grants reissued below). Every
-- existing caller then needs exactly one thing: its own
-- feed_items_is_visible_to(...) call gains a trailing fi.community_id (or,
-- for feed_items' own RLS policy, a bare community_id) argument, sourced
-- from a column every call site already has in scope via its own `fi`
-- alias — no new join anywhere. No payload, return signature, or grant
-- changes on any of the six caller functions; every body below is
-- otherwise byte-for-byte identical to its current live definition.
--
-- Eleven RLS policies across nine tables (feed_items itself,
-- progress_updates, progress_update_media, feed_item_bookmarks,
-- feed_item_comments x2, storage.objects x2, recommendations,
-- opportunities, help_requests) call feed_items_is_visible_to directly in
-- their USING/WITH CHECK clause, which makes them dependent objects of its
-- exact signature — confirmed live, not assumed, when a first attempt at a
-- plain DROP FUNCTION failed with 2BP01 listing all eleven. ALTER POLICY
-- cannot be used here because it would need to reference the new signature
-- before that function exists (or the old one after it's gone) — there is
-- no valid intermediate state. DROP ... CASCADE removes the function and
-- all eleven policies together; each is then recreated immediately below
-- with CREATE POLICY, identical in every respect (table, command, role,
-- predicate) to its current live definition except for the one trailing
-- community_id argument — never dropped without being recreated in the
-- same statement batch.

drop function public.feed_items_is_visible_to(
  uuid, text, text, text, text[], text[], text[], text, text
) cascade;

create function public.feed_items_is_visible_to(
  p_author_id uuid,
  p_visibility text,
  p_status text,
  p_goal_category text,
  p_obstacle_tag_slugs text[],
  p_intent_slugs text[],
  p_skill_tags text[],
  p_location_slug text,
  p_language text,
  p_community_id uuid
)
returns boolean
language sql
stable
security invoker
as $$
  select
    not public.is_blocked_pair(auth.uid(), p_author_id)
    and (
      auth.uid() = p_author_id
      or (
        p_community_id is not null
        and public.is_community_member(p_community_id, auth.uid())
      )
      or (
        p_community_id is null
        and (
          exists (
            select 1 from public.follows f
            where f.follower_id = auth.uid() and f.followee_id = p_author_id and f.status = 'accepted'
          )
          or (
            p_visibility = 'discoverable'
            and p_status = 'published'
            and exists (
              select 1 from public.profiles_public pr
              where pr.id = p_author_id
                and pr.is_private = false
                and pr.created_at < now() - interval '24 hours'
            )
            and (
              (
                p_goal_category is not null
                and exists (
                  select 1 from public.user_goals ug
                  where ug.user_id = auth.uid()
                    and ug.status = 'active'
                    and ug.goal_type_slug is not null
                    and public.goal_type_category(ug.goal_type_slug) = p_goal_category
                )
              )
              or (
                p_obstacle_tag_slugs is not null
                and exists (
                  select 1 from public.user_obstacles uo
                  where uo.user_id = auth.uid()
                    and uo.status = 'open'
                    and uo.tag_slug = any(p_obstacle_tag_slugs)
                )
              )
              or (
                p_intent_slugs is not null
                and exists (
                  select 1 from public.user_intents ui
                  where ui.user_id = auth.uid()
                    and ui.intent_slug = any(p_intent_slugs)
                    and ui.seq = (select max(seq) from public.user_intents where user_id = auth.uid())
                )
              )
              or (
                p_skill_tags is not null
                and exists (
                  select 1 from public.user_memory um
                  where um.user_id = auth.uid() and um.category = 'skill' and um.key = any(p_skill_tags)
                )
              )
              or (
                p_location_slug is not null
                and exists (
                  select 1 from public.user_memory um
                  where um.user_id = auth.uid() and um.category = 'location_preference' and um.value = p_location_slug
                )
              )
              or (
                p_language is not null
                and exists (
                  select 1 from public.user_memory um
                  where um.user_id = auth.uid() and um.category = 'language' and um.value = p_language
                )
              )
            )
          )
        )
      )
    );
$$;

comment on function public.feed_items_is_visible_to is
  'Row-level readability for a feed_items row, given its own column
   values. A block (either direction) is absolute and checked first. Self
   always passes. A community post (community_id not null) is visible only
   to the author or a current member of that community — via
   is_community_member(), the same canonical membership check
   community_members'' own RLS policy uses — never via follow status or the
   discoverable/relevance tier, which is gated off entirely for community
   posts (Task 9.5). An ordinary post (community_id null) uses the
   original self/accepted-follow/discoverable-and-relevance-matched logic,
   unchanged. See get_opportunity_feed for how the same tags drive
   ranking, not just visibility.';

-- Both revokes are required, not just the PUBLIC one: Supabase auto-grants
-- execute to anon at function-creation time via a schema-level default
-- privilege, independent of PUBLIC's own grant — confirmed live here (a
-- first attempt with only the PUBLIC revoke left anon with execute).
revoke execute on function public.feed_items_is_visible_to(
  uuid, text, text, text, text[], text[], text[], text, text, uuid
) from public;
revoke execute on function public.feed_items_is_visible_to(
  uuid, text, text, text, text[], text[], text[], text, text, uuid
) from anon;
grant execute on function public.feed_items_is_visible_to(
  uuid, text, text, text, text[], text[], text[], text, text, uuid
) to authenticated;

-- Dependent RLS policies -----------------------------------------------------
--
-- All eleven were dropped by the CASCADE above and are recreated here, each
-- identical to its current live definition (same table, command, role,
-- predicate) except for the one trailing community_id argument. All of them
-- already join feed_items as `fi` (or, for feed_items' own policy,
-- reference its own columns bare), so no restructuring beyond that one
-- argument was needed.

create policy "Users can read visible feed items"
on public.feed_items
for select
to authenticated
using (
  author_id = auth.uid()
  or public.feed_items_is_visible_to(
    author_id, visibility, status, goal_category, obstacle_tag_slugs, intent_slugs, skill_tags,
    location_slug, language, community_id
  )
);

create policy "Users can read visible progress updates"
on public.progress_updates
for select
to authenticated
using (
  author_id = auth.uid()
  or exists (
    select 1 from public.feed_items fi
    where fi.id = progress_updates.id
      and fi.status = 'published'
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category,
        fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
  )
);

create policy "Users can read visible progress update media"
on public.progress_update_media
for select
to authenticated
using (
  author_id = auth.uid()
  or exists (
    select 1 from public.progress_updates pu
    join public.feed_items fi on fi.id = pu.id
    where pu.id = progress_update_media.progress_update_id
      and fi.status = 'published'
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category,
        fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
  )
);

create policy "Users can bookmark visible feed items"
on public.feed_item_bookmarks
for insert
to authenticated
with check (
  auth.uid() = user_id
  and exists (
    select 1 from public.feed_items fi
    where fi.id = feed_item_bookmarks.feed_item_id
      and fi.status = 'published'
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category,
        fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
  )
);

create policy "Users can read comments on visible feed items"
on public.feed_item_comments
for select
to authenticated
using (
  exists (
    select 1 from public.feed_items fi
    where fi.id = feed_item_comments.feed_item_id
      and fi.status = 'published'
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category,
        fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
  )
);

create policy "Users can comment on visible feed items"
on public.feed_item_comments
for insert
to authenticated
with check (
  author_id = auth.uid()
  and exists (
    select 1 from public.feed_items fi
    where fi.id = feed_item_comments.feed_item_id
      and fi.status = 'published'
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category,
        fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
  )
);

create policy "Users can read visible progress media objects"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'progress-media'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (
      select 1 from public.feed_items fi
      where fi.id = ((storage.foldername(name))[2])::uuid
        and fi.status = 'published'
        and public.feed_items_is_visible_to(
          fi.author_id, fi.visibility, fi.status, fi.goal_category,
          fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
        )
    )
  )
);

create policy "Users can read visible recommendations"
on public.recommendations
for select
to authenticated
using (
  author_id = auth.uid()
  or exists (
    select 1 from public.feed_items fi
    where fi.id = recommendations.id
      and fi.status = 'published'
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category,
        fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
  )
);

create policy "Users can read visible recommendation media objects"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'recommendation-media'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (
      select 1 from public.feed_items fi
      where fi.id = ((storage.foldername(name))[2])::uuid
        and fi.status = 'published'
        and public.feed_items_is_visible_to(
          fi.author_id, fi.visibility, fi.status, fi.goal_category,
          fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
        )
    )
  )
);

create policy "Users can read visible opportunities"
on public.opportunities
for select
to authenticated
using (
  author_id = auth.uid()
  or exists (
    select 1 from public.feed_items fi
    where fi.id = opportunities.id
      and fi.status = 'published'
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category,
        fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
  )
);

create policy "Users can read visible help requests"
on public.help_requests
for select
to authenticated
using (
  author_id = auth.uid()
  or exists (
    select 1 from public.feed_items fi
    where fi.id = help_requests.id
      and fi.status = 'published'
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category,
        fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
      )
  )
);

-- get_opportunity_feed --------------------------------------------------------
-- Body unchanged except each of the five feed_items_is_visible_to(...)
-- calls gains a trailing fi.community_id argument.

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
   clear the relevance gate in feed_items_is_visible_to. Ordered by a
   deterministic score (goal/obstacle/intent/skill/location/language match
   + a small follow bonus + bounded recency — never engagement counts),
   interleaved per-kind for diversity. Pass the last row''s page_rank as
   the next page''s p_cursor_page_rank; omit it for the first page.
   p_kinds optionally restricts the result to specific feed_items.kind
   values (Task 9.8) — omit or pass null for today''s unfiltered
   behavior. All future ranking/recommendation logic lives inside this
   function body, the same property get_home_feed already has.';

-- get_profile_feed ------------------------------------------------------------
-- Body unchanged except each of the five feed_items_is_visible_to(...)
-- calls gains a trailing fi.community_id argument.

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
   kind union and the same feed_items_is_visible_to() gate, no scoring or
   interleaving. Cursor on the last row''s seq; omit for the first page.';

-- search_feed_items -------------------------------------------------------
-- Body unchanged except each of the five feed_items_is_visible_to(...)
-- calls gains a trailing fi.community_id argument.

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
   recommendation titles/reasons, and opportunity/help_request titles/
   descriptions, gated by the same feed_items_is_visible_to() predicate as
   every other feed query. Ordered by recency only — no ranking, no
   popularity or engagement signal. First page only.';

-- get_feed_item_comments --------------------------------------------------
-- Body unchanged except its one feed_items_is_visible_to(...) call gains a
-- trailing fi.community_id argument. Return signature is unchanged, so a
-- plain create or replace suffices (no drop needed this time).

create or replace function public.get_feed_item_comments(
  p_feed_item_id uuid,
  p_cursor_seq bigint default null,
  p_limit int default 20
)
returns table (
  id uuid,
  feed_item_id uuid,
  author_id uuid,
  author_username text,
  author_display_name text,
  author_avatar_path text,
  body text,
  created_at timestamptz,
  seq bigint,
  acknowledged_at timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    fic.id, fic.feed_item_id, fic.author_id,
    pr.username, pr.display_name, pr.avatar_path,
    fic.body, fic.created_at, fic.seq, fic.acknowledged_at
  from public.feed_item_comments fic
  join public.profiles_public pr on pr.id = fic.author_id
  where fic.feed_item_id = p_feed_item_id
    and fic.status = 'published'
    and not public.is_blocked_pair(auth.uid(), fic.author_id)
    and exists (
      select 1 from public.feed_items fi
      where fi.id = fic.feed_item_id
        and fi.status = 'published'
        and public.feed_items_is_visible_to(
          fi.author_id, fi.visibility, fi.status, fi.goal_category,
          fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
        )
    )
    and (p_cursor_seq is null or fic.seq < p_cursor_seq)
  order by fic.seq desc
  limit p_limit;
$$;

comment on function public.get_feed_item_comments is
  'Newest-first comment list for one feed item, gated by the same
   feed_items_is_visible_to() predicate as every other feed query, plus a
   per-comment-author block check (either direction) independent of the
   parent item''s own visibility. Returns acknowledged_at (Task 9.4) so a
   client can render "marked as helpful" without a second round trip. Pass
   the last row''s seq as the next page''s cursor; omit for the first
   page.';

-- create_report -------------------------------------------------------------
-- Body unchanged except its two feed_items_is_visible_to(...) calls
-- (feed_item kind, comment kind) each gain a trailing fi.community_id
-- argument. Return signature is unchanged, so a plain create or replace
-- suffices.

create or replace function public.create_report(
  p_kind text,
  p_reason text,
  p_target_id uuid,
  p_details text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid := gen_random_uuid();
  v_details text := nullif(trim(coalesce(p_details, '')), '');
begin
  if p_kind not in ('user', 'feed_item', 'comment') then
    raise exception 'Unknown report kind.';
  end if;

  if p_reason not in ('spam', 'harassment', 'hate_speech', 'sexual_content', 'violence', 'misinformation', 'other') then
    raise exception 'Unknown report reason.';
  end if;

  if v_details is not null and char_length(v_details) > 1000 then
    raise exception 'Details are too long.';
  end if;

  if p_kind = 'user' then
    if not exists (select 1 from public.profiles_public where id = p_target_id) then
      raise exception 'This account could not be found.';
    end if;
    insert into public.reports (id, reporter_id, kind, reported_user_id, reason, details)
    values (v_id, auth.uid(), 'user', p_target_id, p_reason, v_details);

  elsif p_kind = 'feed_item' then
    if not exists (
      select 1 from public.feed_items fi
      where fi.id = p_target_id
        and fi.status = 'published'
        and public.feed_items_is_visible_to(
          fi.author_id, fi.visibility, fi.status, fi.goal_category,
          fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
        )
    ) then
      raise exception 'This item is not available to report.';
    end if;
    insert into public.reports (id, reporter_id, kind, reported_feed_item_id, reason, details)
    values (v_id, auth.uid(), 'feed_item', p_target_id, p_reason, v_details);

  else
    if not exists (
      select 1 from public.feed_item_comments fic
      join public.feed_items fi on fi.id = fic.feed_item_id
      where fic.id = p_target_id
        and fic.status = 'published'
        and fi.status = 'published'
        and public.feed_items_is_visible_to(
          fi.author_id, fi.visibility, fi.status, fi.goal_category,
          fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
        )
    ) then
      raise exception 'This comment is not available to report.';
    end if;
    insert into public.reports (id, reporter_id, kind, reported_comment_id, reason, details)
    values (v_id, auth.uid(), 'comment', p_target_id, p_reason, v_details);
  end if;

  return v_id;
exception
  when unique_violation then
    raise exception 'You''ve already reported this.';
end;
$$;

comment on function public.create_report is
  'Single creation entry point for all three report kinds. Validates kind/
   reason against the fixed lists, confirms the target exists and (for
   feed_item/comment) is visible to the reporter, translates a duplicate-
   report attempt into a friendly message. Never changes what the
   reporter or anyone else sees. Generates its own id and inserts it
   explicitly rather than using RETURNING — see
   20260721130200_fix_create_report_returning_rls_conflict.sql for why
   RETURNING is incompatible with reports'' zero-SELECT-policy design.';

-- get_video_feed --------------------------------------------------------------
-- Body unchanged except its one feed_items_is_visible_to(...) call gains a
-- trailing fi.community_id argument. Return signature is unchanged, so a
-- plain create or replace suffices.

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
    and (p_cursor_seq is null or fi.seq < p_cursor_seq)
  order by fi.seq desc
  limit p_limit;
$function$;

comment on function public.get_video_feed is
  'Reverse-chronological, cursor-by-seq feed of format=video posts only.
   Reuses feed_items_is_visible_to (Task 4.2 sibling of
   get_opportunity_feed/get_profile_feed/search_feed_items). Chronological
   only, no tag-based ranking (see the Year 1 architecture audit).';
