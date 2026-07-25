-- Zolop: Year 1 Phase 2 (Task 2.1) — profile-media storage foundation
--
-- The first PUBLIC bucket in this project. Every existing bucket
-- (post-media, progress-media, recommendation-media) is private with
-- access mediated by a signed-URL-generating SELECT policy, because feed
-- content has real visibility rules (self/follow/discoverable-tier,
-- blocking) that must be enforced at read time. Avatars, banners, and
-- brand logos have no equivalent rule to enforce: avatar_path is already
-- returned by the public profiles_public view with no gating beyond that
-- view's own grant, and profile images render on nearly every screen per
-- session (feed rows, comment rows, notification rows, search results) —
-- signing all of them at that frequency would be a much larger, more
-- frequent operation than resolveMediaUrls' per-feed-page batching, for
-- content with no confidentiality boundary to protect. See the Year 1
-- architecture audit, §5A, for the full reasoning and the explicit
-- statement that this bucket's public visibility and post-media's private
-- visibility are intentional, differing choices that must not be unified
-- without a dedicated review.
--
-- Path convention: {user_id}/avatar-{uuid}.{ext} (and, later,
-- banner-{uuid}.{ext} / logo-{uuid}.{ext}) — a NEW unique path per
-- upload, never a fixed slot overwritten in place. This is deliberate,
-- not incidental: it means replacing an image is entirely a database
-- concern (repoint profiles.avatar_path to the new path) with no cache-
-- invalidation problem to solve, since no client or CDN ever has a
-- reason to re-request the old URL once the database no longer
-- references it. Cleanup of the old object is a storage-hygiene concern
-- only, handled best-effort client-side in a later task (Task 2.2), never
-- a correctness concern.
--
-- Unlike every prior bucket migration in this project, allowed_mime_types
-- is set directly on the storage.buckets row here, not left to
-- config.toml alone. config.toml only seeds local `supabase start`
-- development — it has no effect on the hosted project this codebase is
-- actually verified against, and the existing post-media/progress-media
-- migrations never set allowed_mime_types on the row itself, meaning
-- their mime-type allowlist has likely never been enforced on the hosted
-- project at all (a pre-existing gap, out of scope to fix here). Task 2.1
-- explicitly requires verifying that an unsupported mime type is
-- rejected, so it must be enforced for real.
--
-- No SELECT policy is defined: because this bucket is public, object GET
-- requests are served directly by Supabase's storage/CDN layer, bypassing
-- storage.objects' RLS entirely. A SELECT policy on this table would only
-- govern the management API (e.g. listing objects), not the actual public
-- asset-serving path, so omitting it is correct, not an oversight.
--
-- No UPDATE policy is defined: replacement is always upload-new-path-
-- then-delete-old-path (see path convention above), never an in-place
-- overwrite, so no update capability is ever needed.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-media',
  'profile-media',
  true, -- public: see the reasoning above and the Year 1 audit §5A
  8388608, -- 8 MiB
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create policy "Users can upload their own profile media objects"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'profile-media'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "Users can delete their own profile media objects"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'profile-media'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- Administrative deletion of a *reported* file belonging to another user
-- is deliberately not covered by any policy here — no role or RPC for
-- this exists anywhere in the codebase, and building one is out of scope
-- for Task 2.1. Acting on such a report requires a service-role-
-- authenticated action (matching delete-account's precedent as the only
-- place a service-role key is used anywhere in this project), performed
-- manually, out-of-band. See the Year 1 audit §5A/§6A.
