-- Zolop: Phase 10, Task 10.3 — poll media via the existing consolidated
-- upload infrastructure
--
-- This migration creates exactly one new object: the poll_media table.
-- No new storage bucket, no new or modified storage policy. Poll media
-- is stored in the existing recommendation-media bucket, whose read/
-- insert policies (20260720100100_create_recommendation_media_storage.sql)
-- are already kind-agnostic: they parse the object path's second segment
-- as a feed_items.id and call feed_items_is_visible_to() directly,
-- referencing neither the recommendations table nor any recommendation-
-- specific logic anywhere in the policy body. progress-media's own policy
-- (20260719150200_create_progress_media_storage.sql) is structurally
-- identical for the same reason — both buckets' own migration comments
-- state their separation from each other was to mirror table-level
-- separation stylistically, not because of any storage-layer technical
-- requirement. Nothing here needed to change to support a third kind.
--
-- Approved poll media path: {author_id}/{poll_id}/poll/{filename} — three
-- segments before the filename, not two like every existing kind. This is
-- still fully compatible with the existing policy unmodified:
-- storage.foldername(name) returns every folder segment as an array
-- ([1]=author_id, [2]=poll_id, [3]="poll"), and the existing policy only
-- ever reads indices [1] and [2] — the trailing "poll" segment at [3] is
-- simply never referenced, confirmed empirically in this task's own
-- verification, not assumed from reading the policy body alone.
--
-- poll_media mirrors progress_update_media's shape (position/media_type/
-- storage_path/poster_path/width/height/duration_ms), with the same
-- departure from that table's own precedent that polls itself already
-- made: no local author_id column. There is only one author_id anywhere
-- in a poll's chain (feed_items.author_id), so the composite-FK
-- ownership-integrity pattern post_media/progress_update_media use (a
-- second, independently-writable author_id column paired against it) has
-- nothing to guard against here — the FK is a plain single-column
-- reference to polls(id), and both RLS policies below read authorship
-- from the joined feed_items row instead, the same unified-EXISTS shape
-- Task 10.1 already established for polls itself.

create table public.poll_media (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls (id) on delete cascade,
  position smallint not null default 0 check (position >= 0 and position < 10),
  media_type text not null check (media_type in ('image', 'video')),
  storage_path text not null,
  poster_path text,
  width integer,
  height integer,
  duration_ms integer,
  created_at timestamptz not null default now(),
  constraint poll_media_position_unique unique (poll_id, position)
);

comment on table public.poll_media is
  'Media items for a poll (Task 10.3). storage_path/poster_path are paths
   within the existing recommendation-media storage bucket, under
   {author_id}/{poll_id}/poll/{filename} — never public URLs, no dedicated
   poll-media bucket was created. Deliberately no author_id column,
   matching polls'' own precedent: ownership is read from
   feed_items.author_id via the join in both RLS policies below, not
   duplicated. No creation RPC exists yet.';

-- No separate index beyond what the unique (poll_id, position) constraint
-- already provides — its own supporting index already leads with poll_id,
-- fully serving "all media for poll X" without a second, redundant index.

alter table public.poll_media enable row level security;

create policy "Users can read visible poll media"
on public.poll_media
for select
to authenticated
using (
  exists (
    select 1 from public.feed_items fi
    where fi.id = poll_media.poll_id
      and (
        fi.author_id = auth.uid()
        or (
          fi.status = 'published'
          and public.feed_items_is_visible_to(
            fi.author_id, fi.visibility, fi.status, fi.goal_category,
            fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
          )
        )
      )
  )
);

create policy "Users can insert media on their own polls"
on public.poll_media
for insert
to authenticated
with check (
  exists (
    select 1 from public.feed_items fi
    where fi.id = poll_media.poll_id and fi.author_id = auth.uid()
  )
);

-- No update/delete policy: fixed at creation, matching post_media/
-- progress_update_media's own posture.

revoke all on public.poll_media from public, anon, authenticated;
grant select, insert on public.poll_media to authenticated;
