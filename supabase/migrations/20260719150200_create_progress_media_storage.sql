-- Zolop: Opportunity Feed — progress-media storage bucket
--
-- A separate private bucket from post-media, not a shared one — keeps the
-- per-kind separation already established at the table level (progress_
-- update_media is its own table, not a reuse of post_media) consistent at
-- the storage level too, and avoids post-media's own policy needing to
-- learn a second kind's visibility shape.
--
-- Path convention: {author_id}/{progress_update_id}/{media_id}-{index}.{ext},
-- same as post-media, so storage.foldername(name)'s first segment is
-- always the author's uid. Progress updates have no per-author-only
-- visibility helper the way posts have post_is_visible_to (they're
-- visible via feed_items_is_visible_to, which needs the *item's* own
-- visibility/tag columns, not just its author) — so the read policy
-- parses the progress_update_id out of the path's second segment and
-- joins feed_items directly. A malformed path segment fails the ::uuid
-- cast with an error rather than silently passing — fails closed.

insert into storage.buckets (id, name, public, file_size_limit)
values ('progress-media', 'progress-media', false, 52428800) -- 50 MiB, matching post-media's limit
on conflict (id) do nothing;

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
          fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language
        )
    )
  )
);

create policy "Users can upload their own progress media objects"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'progress-media'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- No update/delete storage policy, same posture as post-media: an
-- abandoned upload becomes an orphaned object, acceptable for now, a
-- cleanup job is explicitly deferred, not designed here.
