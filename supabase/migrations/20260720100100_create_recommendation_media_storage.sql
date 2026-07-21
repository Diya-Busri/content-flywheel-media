-- Zolop: Opportunity Feed — recommendation-media storage bucket
--
-- A separate private bucket from post-media/progress-media, not a shared
-- one — keeps the per-kind separation already established at the table
-- level consistent at the storage level too. Path convention:
-- {author_id}/{recommendation_id}/{filename} — same two-segment scheme as
-- progress-media (only ever one image, so no index suffix is needed).
--
-- Recommendations have no per-author-only visibility helper the way posts
-- have post_is_visible_to — they're visible via feed_items_is_visible_to,
-- which needs the *item's* own visibility/tag columns, not just its
-- author — so the read policy parses the recommendation_id out of the
-- path's second segment and joins feed_items directly, copying
-- progress-media's policy body exactly (20260719150200_create_progress_
-- media_storage.sql) with the bucket id swapped. A malformed path segment
-- fails the ::uuid cast with an error rather than silently passing —
-- fails closed, not open.

insert into storage.buckets (id, name, public, file_size_limit)
values ('recommendation-media', 'recommendation-media', false, 52428800) -- 50 MiB, matching the other media buckets
on conflict (id) do nothing;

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
          fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language
        )
    )
  )
);

create policy "Users can upload their own recommendation media objects"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'recommendation-media'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- No update/delete storage policy, same posture as post-media/progress-
-- media: an abandoned upload becomes an orphaned object, acceptable for
-- now, a cleanup job is explicitly deferred, not designed here.
