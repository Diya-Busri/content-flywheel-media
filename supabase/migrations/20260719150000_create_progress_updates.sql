-- Zolop: Opportunity Feed — Progress Update (Phase 2, first new item kind)
--
-- progress_updates is a feed_items detail table, following the exact
-- pattern posts already established: id = feed_items.id, composite FK
-- back to feed_items (id, author_id) so a mismatched author is
-- structurally impossible. Progress Update stays visibility='network'
-- always (self + accepted-follow only) — it is deliberately not one of
-- the discoverable kinds (that's Poll/Opportunity/Help Request only, per
-- the product direction already recorded in the Opportunity Feed plan),
-- so no discoverability logic is added here.
--
-- user_goal_id is a simple, nullable FK — not the composite-FK ownership
-- pattern post_media/user_obstacles use — because a composite FK's
-- on delete set null can't coexist with author_id being not null (the
-- same reason user_goals.id is referenced simply, not compositely, by
-- user_intents.user_goal_id). Ownership is instead validated by the
-- create_progress_update RPC (see the next migration) and, as defense in
-- depth, by this table's own INSERT policy below.
--
-- goal_label is a denormalized snapshot of the linked goal's display
-- label at creation time, resolved client-side (the client already holds
-- the full goal row plus packages/shared/src/goals.ts's getGoalType()) —
-- NOT a live join. user_goals' own SELECT RLS is strictly self-only, so a
-- feed viewer reading someone else's progress update could never join
-- their user_goals row anyway; the snapshot is the only way to show
-- "which goal" cross-user. This also means a later goal rename does not
-- retroactively change what an already-posted update displays — accepted
-- and correct, a progress update is a record of a moment, not a live
-- pointer.

create table public.progress_updates (
  id uuid primary key,
  author_id uuid not null references auth.users (id) on delete cascade,
  user_goal_id uuid references public.user_goals (id) on delete set null,
  goal_label text,
  body text not null check (char_length(body) between 1 and 2200),
  stage_from text check (stage_from in ('exploring', 'planning', 'building', 'launched', 'growing')),
  stage_to text check (stage_to in ('exploring', 'planning', 'building', 'launched', 'growing')),
  created_at timestamptz not null default now(),
  constraint progress_updates_id_author_id_key unique (id, author_id),
  constraint progress_updates_feed_item_fk
    foreign key (id, author_id) references public.feed_items (id, author_id) on delete cascade
);

comment on table public.progress_updates is
  'feed_items detail table for kind = progress_update. Immutable once
   posted (no update policy) — a progress log reads as a genuine record;
   retraction is soft-delete via feed_items.status, not editing. See
   goal_label''s column comment for why the linked goal''s display label
   is snapshotted here rather than joined live.';

create index progress_updates_user_goal_id_idx on public.progress_updates (user_goal_id);

alter table public.progress_updates enable row level security;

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
        fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language
      )
  )
);

create policy "Users can insert their own progress updates"
on public.progress_updates
for insert
to authenticated
with check (
  author_id = auth.uid()
  and (
    user_goal_id is null
    or exists (select 1 from public.user_goals g where g.id = user_goal_id and g.user_id = auth.uid())
  )
);

-- No update policy: immutable once posted. No delete policy: retired via
-- feed_items.status = 'deleted', consistent with posts.

grant select, insert on public.progress_updates to authenticated;

-- progress_update_media --------------------------------------------------
--
-- Its own table, composite-FK'd to progress_updates — not a reuse of
-- post_media, which is hard-tied to posts. Columns are deliberately
-- identical to post_media's, which pays off in client-side rendering
-- reuse (FeedProgressUpdateMedia can share post_media's carousel/video
-- rendering components structurally, not just by convention).

create table public.progress_update_media (
  id uuid primary key default gen_random_uuid(),
  progress_update_id uuid not null,
  author_id uuid not null references auth.users (id) on delete cascade,
  position smallint not null default 0 check (position >= 0 and position < 10),
  media_type text not null check (media_type in ('image', 'video')),
  storage_path text not null,
  poster_path text,
  width integer,
  height integer,
  duration_ms integer,
  created_at timestamptz not null default now(),
  constraint progress_update_media_fk
    foreign key (progress_update_id, author_id)
    references public.progress_updates (id, author_id) on delete cascade,
  constraint progress_update_media_position_unique unique (progress_update_id, position)
);

comment on table public.progress_update_media is
  'Media items for a progress update. storage_path/poster_path are paths
   within the progress-media storage bucket (see the storage migration),
   never public URLs.';

create index progress_update_media_progress_update_id_idx on public.progress_update_media (progress_update_id);

alter table public.progress_update_media enable row level security;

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
        fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language
      )
  )
);

create policy "Users can insert media on their own progress updates"
on public.progress_update_media
for insert
to authenticated
with check (
  author_id = auth.uid()
  and exists (
    select 1 from public.progress_updates pu
    where pu.id = progress_update_media.progress_update_id and pu.author_id = auth.uid()
  )
);

-- No update/delete policy: fixed at creation, same posture as post_media.

grant select, insert on public.progress_update_media to authenticated;
