-- Zolop: Opportunity Feed (Phase 1) — feed_items envelope
--
-- feed_items is the polymorphic index every feed item kind (post, poll,
-- opportunity, help_request, progress_update, and future kinds) is
-- registered into. It holds only kind-agnostic fields plus the
-- goal/obstacle/intent/skill/location/language tags used for ranking and
-- discovery (see feed_items_is_visible_to below) — every kind-specific
-- field lives in its own detail table (polls, opportunities, ...), each
-- with id = feed_items.id and a composite FK back to
-- feed_items (id, author_id), the same ownership-integrity pattern
-- post_media already uses against posts.
--
-- posts itself is NOT retrofitted to be owned by feed_items — it already
-- has real, live FK dependents (post_media, likes, bookmarks, comments,
-- reposts) and a storage policy keyed on post_is_visible_to(author_id).
-- Changing what posts.id means would touch all of that for no benefit.
-- Instead, feed_items is backfilled with one row per existing post
-- (kind = 'post', reusing posts.id directly as feed_items.id) and posts
-- gains one additive composite FK pointing at feed_items — see the bottom
-- of this file. No column is added to posts, no data is touched there, and
-- no existing RLS/grant on posts changes.

-- goal_type_category ----------------------------------------------------
--
-- Mirrors packages/shared/src/goals.ts GOAL_TYPES' slug -> category
-- mapping. Goal types are deliberately code-owned config, not a DB lookup
-- table (see that file's own comment), so this mapping can't be joined in
-- SQL — it has to be reproduced here instead. Kept in sync by convention
-- with goals.ts, the same manual-sync relationship every other code-owned
-- taxonomy already has with its DB CHECK constraint; update both together
-- when GOAL_TYPES changes.

create or replace function public.goal_type_category(p_goal_type_slug text)
returns text
language sql
immutable
as $$
  select case p_goal_type_slug
    when 'enjoy_and_share_content' then 'hobby'
    when 'get_first_freelance_client' then 'freelance'
    when 'grow_audience' then 'content'
    when 'launch_digital_product' then 'business'
    when 'open_a_coffee_shop' then 'business'
    when 'start_a_clothing_brand' then 'business'
    when 'find_a_job' then 'career'
    when 'become_a_content_creator' then 'content'
    when 'build_a_saas' then 'business'
    when 'improve_fitness_or_wellbeing' then 'wellbeing'
    when 'learn_a_new_skill' then 'skill'
    when 'find_a_collaborator' then 'relationship'
    when 'hire_someone' then 'business'
    when 'increase_sales' then 'business'
    when 'turn_audience_into_business' then 'business'
    else null
  end;
$$;

comment on function public.goal_type_category is
  'Mirrors packages/shared/src/goals.ts GOAL_TYPES'' slug->category
   mapping. Update both together when GOAL_TYPES changes.';

grant execute on function public.goal_type_category(text) to authenticated;

-- feed_items_is_visible_to -----------------------------------------------
--
-- Takes column values directly (author_id, visibility, status, and the tag
-- columns), never a feed_items id — feed_items' own SELECT policy uses
-- this function, and if it queried feed_items internally that would be a
-- self-referential subquery on the very table the policy protects
-- (recursive RLS). Taking values instead of re-reading the row sidesteps
-- that entirely, the same reason post_is_visible_to takes p_author_id
-- rather than a post id.
--
-- Two-tier visibility, matching the product decision that follow status is
-- a ranking boost, not a visibility gate, for discoverable items:
--   1. Network tier: self OR accepted-follow always sees the item,
--      regardless of its visibility/tag columns. Unchanged from how posts
--      work today.
--   2. Discovery tier: only reachable when visibility = 'discoverable',
--      the item is published, and the author's account is public — a
--      private account's content never surfaces outside its follow
--      network no matter what visibility is set to. Within that, the item
--      must also clear a relevance gate: at least one of the caller's own
--      active goals/open obstacles/current intent/skills/location/language
--      preference has to match one of the item's tags. Recency alone is
--      never sufficient — an untagged or non-matching discoverable item is
--      simply invisible to a non-follower, which is what keeps discovery
--      "highly relevant" rather than a public firehose.
--   3. Account-age gate: a discoverable item from an account created in
--      the last 24 hours does not reach non-followers, a minimal, cheap
--      lever against "post a fake opportunity, disappear" abuse. Not a
--      full trust/reputation system — see the Opportunity Feed plan's
--      risk section for that.
--
-- Every table queried here (user_goals, user_obstacles, user_intents,
-- user_memory) has self-only SELECT RLS, and this function runs security
-- invoker (as the calling user), so these subqueries naturally return only
-- the caller's own rows without needing an explicit auth.uid() = user_id
-- filter to be "trusted" — the filter is still written explicitly below
-- for clarity, matching this codebase's existing style.

create or replace function public.feed_items_is_visible_to(
  p_author_id uuid,
  p_visibility text,
  p_status text,
  p_goal_category text,
  p_obstacle_tag_slugs text[],
  p_intent_slugs text[],
  p_skill_tags text[],
  p_location_slug text,
  p_language text
)
returns boolean
language sql
stable
security invoker
as $$
  select
    auth.uid() = p_author_id
    or exists (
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
          -- 'language' is not yet a valid user_memory category (added in a
          -- later Opportunity Feed migration) — this exists-clause simply
          -- matches nothing until then, which is the correct, safe default
          -- rather than an error.
          p_language is not null
          and exists (
            select 1 from public.user_memory um
            where um.user_id = auth.uid() and um.category = 'language' and um.value = p_language
          )
        )
      )
    );
$$;

comment on function public.feed_items_is_visible_to is
  'Row-level readability for a feed_items row, given its own column
   values (never re-queries feed_items itself, to avoid recursive RLS).
   Self and accepted-follow always pass. A discoverable, published item
   from a public, non-brand-new account additionally passes if it shares
   at least one goal/obstacle/intent/skill/location/language tag with the
   caller''s own profile. See get_opportunity_feed for how these same tags
   drive ranking, not just visibility.';

grant execute on function public.feed_items_is_visible_to(
  uuid, text, text, text, text[], text[], text[], text, text
) to authenticated;

-- feed_items --------------------------------------------------------------

create table public.feed_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('post', 'poll', 'opportunity', 'help_request', 'progress_update')),
  author_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'published' check (status in ('published', 'deleted', 'flagged')),
  -- Author-controlled privacy gate, independent of profiles.is_private.
  -- 'network' = today's post behaviour (self + accepted-follow only).
  -- 'discoverable' = eligible for cross-network discovery (subject to the
  -- relevance/trust gates above), but the client only actually offers this
  -- as a choice for poll/opportunity/help_request at creation time — post
  -- and progress_update stay 'network' in practice, even though the
  -- column technically allows either for any kind.
  visibility text not null default 'network' check (visibility in ('network', 'discoverable')),
  -- Ranking/discovery match tags. Nullable — tagging is optional, the same
  -- posture user_obstacles already takes toward tag_slug/note.
  goal_category text,
  obstacle_tag_slugs text[],
  intent_slugs text[],
  skill_tags text[],
  location_slug text,
  language text,
  seq bigint generated always as identity,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Target of every per-kind detail table's composite FK (polls,
  -- opportunities, help_requests, progress_updates, and posts itself via
  -- the alter table at the bottom of this file) — makes a mismatched
  -- author structurally impossible, the same guarantee
  -- posts_id_author_id_key already gives post_media.
  constraint feed_items_id_author_id_key unique (id, author_id)
);

comment on table public.feed_items is
  'Polymorphic envelope: one row per feed item of any kind. Kind-specific
   fields live in per-kind detail tables (posts, polls, opportunities,
   help_requests, progress_updates), each with id = feed_items.id and a
   composite FK back to (id, author_id). See the Opportunity Feed
   architecture plan for why posts is not retrofitted under this table.';

create index feed_items_feed_cursor_idx on public.feed_items (created_at desc, seq desc);
create index feed_items_author_idx on public.feed_items (author_id, seq desc);
create index feed_items_discovery_idx on public.feed_items (kind, visibility, status) where visibility = 'discoverable';

create trigger feed_items_set_updated_at
before update on public.feed_items
for each row
execute function public.set_updated_at();

alter table public.feed_items enable row level security;

create policy "Users can read visible feed items"
on public.feed_items
for select
to authenticated
using (
  author_id = auth.uid()
  or public.feed_items_is_visible_to(
    author_id, visibility, status, goal_category, obstacle_tag_slugs, intent_slugs, skill_tags, location_slug, language
  )
);

create policy "Users can insert their own feed items"
on public.feed_items
for insert
to authenticated
with check (author_id = auth.uid());

create policy "Users can update their own feed items"
on public.feed_items
for update
to authenticated
using (author_id = auth.uid())
with check (author_id = auth.uid());

-- No delete policy: retired via status = 'deleted', consistent with posts.

-- kind/author_id are immutable after insert — a client can re-tag, change
-- visibility, or soft-delete/flag its own item, but can never change what
-- it is or who owns it.
grant select, insert on public.feed_items to authenticated;
grant update (status, visibility, goal_category, obstacle_tag_slugs, intent_slugs, skill_tags, location_slug, language)
  on public.feed_items to authenticated;

-- Backfill: one feed_items row per existing post ---------------------------
--
-- Reuses posts.id directly as feed_items.id (no new column on posts).
-- Inserted in created_at/seq order so feed_items' own identity-generated
-- seq column comes out in the same relative order as posts.seq already
-- was — the tiebreaker only needs to be internally consistent with
-- created_at, not numerically equal to posts.seq.

insert into public.feed_items (id, kind, author_id, status, visibility, created_at, updated_at)
select id, 'post', author_id, status, 'network', created_at, updated_at
from public.posts
order by created_at asc, seq asc;

-- The one change touching the live posts table: additive only (a new
-- constraint, no new column, no data touched, no RLS/grant change). Safe
-- because the backfill above guarantees every posts.id already has a
-- matching feed_items row before this constraint is added. on delete
-- cascade mirrors post_media_post_author_fk's style and keeps the cascade
-- graph unambiguous alongside posts' own direct auth.users cascade.
alter table public.posts
  add constraint posts_feed_item_fk
  foreign key (id, author_id) references public.feed_items (id, author_id) on delete cascade;
