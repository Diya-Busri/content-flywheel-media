-- Zolop: Year 1 Phase 2 (Task 2.1) — fix: delete requires a SELECT policy
--
-- Found during Task 2.1's own live verification against the remote
-- project, before this task was declared complete: the DELETE policy
-- added in 20260722100000_create_profile_media_storage.sql is
-- structurally correct (same auth.uid()-matches-first-path-segment
-- predicate the working INSERT policy already uses) but a real DELETE
-- attempt against the remote Storage API fails with 403 "Access denied",
-- confirmed via a raw REST call against /storage/v1/object/... (not just
-- the JS client, to rule out a client-side quirk) and confirmed the
-- object genuinely still exists afterward (a fresh, cf-cache-status:MISS
-- fetch of its public URL, ruling out a caching artifact).
--
-- Root cause: Supabase's Storage API service checks whether the caller
-- can SELECT an object before it will authorize deleting it — a DELETE
-- policy alone is not sufficient. This is the same class of gotcha as
-- Phase 8's create_report bug (RETURNING on an RLS-enabled table
-- triggering an implicit SELECT-policy check separate from WITH CHECK) —
-- an operation that looks purely like a write still has a read
-- precondition enforced somewhere the write-side policy alone doesn't
-- cover.
--
-- This SELECT policy is scoped to the object's own owner ONLY — it has
-- no effect on the public-read path at all. Public GETs against this
-- bucket are served directly by Supabase's storage/CDN layer because the
-- bucket itself is public (public = true), bypassing storage.objects'
-- RLS entirely; that behavior is unchanged and was independently
-- confirmed working (an anonymous fetch of a public URL succeeds) before
-- this fix, and re-confirmed after it. This policy exists purely so an
-- authenticated user's own DELETE call (and any other Storage-API
-- operation that has an implicit "can you see this row" precondition,
-- e.g. list()) can succeed for objects they own — not to gate reads,
-- which were never gated by RLS for this bucket and still aren't.

create policy "Users can view their own profile media objects"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'profile-media'
  and (storage.foldername(name))[1] = auth.uid()::text
);
