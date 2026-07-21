-- Zolop: Home Feed (Phase 1) — post-media storage bucket and realtime
--
-- First storage bucket in the project — avatar_path exists as a profiles
-- column but no bucket/upload path has ever been built. Object path
-- convention: {author_id}/{post_id}/{media_id}-{index}.{ext} — chosen
-- specifically so storage.foldername(name)'s first segment is always the
-- author's uid, letting the policies below authorize by path alone,
-- without a join.
--
-- The bucket is private. A public bucket would let anyone with a
-- guessed/leaked URL view a private account's media even without
-- following them — RLS on the post_media DB row alone would not be
-- sufficient protection if the bucket itself were public, so visibility
-- has to be enforced at the object level too, reusing the same
-- post_is_visible_to() helper the DB rows use.

insert into storage.buckets (id, name, public, file_size_limit)
values ('post-media', 'post-media', false, 52428800) -- 50 MiB, matching config.toml's file_size_limit
on conflict (id) do nothing;

create policy "Users can read visible post media objects"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'post-media'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.post_is_visible_to(((storage.foldername(name))[1])::uuid)
  )
);

create policy "Users can upload their own post media objects"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'post-media'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- No update/delete storage policy in this phase: an abandoned upload
-- (post never finalized) becomes an orphaned object. Acceptable for the
-- initial launch; a cleanup job is explicitly deferred, not designed here.

-- Realtime ------------------------------------------------------------------
--
-- Currently zero tables are in any realtime publication. posts is added
-- so the client can show a lightweight "new posts" nudge — see the Home
-- Feed architecture plan for why this is never treated as a source of
-- truth to render directly: postgres_changes respects posts' row-level
-- RLS (broader than "followed only"), so a realtime payload could include
-- a public stranger's post that must not appear in the feed itself. The
-- client only uses the event to trigger a real get_home_feed call, which
-- applies the correct narrower filter.

alter publication supabase_realtime add table public.posts;
