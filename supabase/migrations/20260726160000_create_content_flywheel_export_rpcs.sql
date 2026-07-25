-- Zolop: Phase 11, Task 11.3 — claim and record-outcome RPCs
--
-- Both service_role only. Together with the credential RPCs
-- (20260726150000) these are the entire access surface the export edge
-- function (content-flywheel-export) uses — no other table or view in
-- this schema is queried directly by that function.

-- claim_content_flywheel_export_batch ----------------------------------------
--
-- Two responsibilities in one atomic function, deliberately combined:
--
-- 1. Backfill: content_flywheel_sync's own migration (20260726110000 /
--    Task 11.2) explicitly left "when a row is first created" to this
--    task. Resolved here, not via a trigger on posts/polls — a trigger
--    would need to fire correctly across several independent, unrelated
--    transitions (purpose-tagging, publishing, visibility on posts;
--    closing, publishing, visibility on polls), all of which
--    publishable_content (Task 11.1) already resolves into one predicate.
--    Backfilling missing pending rows from that view directly, inside the
--    same function that claims them, needs none of that duplicated logic.
--
-- 2. Atomic bounded claim: a single statement selects, locks (for update
--    ... skip locked — this, not any application-level mutex, is the
--    entire overlap-safety mechanism for concurrent/overlapping
--    invocations), and transitions matching rows to in_progress, then
--    returns their full kind-specific content in the same call. Four
--    independent gates must all hold: (a) allow-listed by
--    publishable_content, (b) pending, or in_progress but stale past the
--    reclamation threshold, (c) the author's latest content_flywheel
--    consent_events row is granted = true, (d) a content_flywheel_
--    credentials row exists for the author. Failing any one gate
--    excludes the row entirely — this is not a partial/best-effort
--    filter.
--
-- Batch size (25) and the stale-reclamation threshold (1 hour) are
-- hardcoded constants, not parameters — the caller here is the trusted
-- export layer, but this still matches check_and_increment_ai_guidance_
-- usage's own posture of never accepting a safety-relevant bound from the
-- caller. Both are the proposed defaults from the approved implementation
-- plan, not independently re-confirmed numeric values; either can change
-- in a later migration with no shape change to anything else.
--
-- content.media only ever includes storagePath (an internal, bucket-
-- relative path) — never a signed URL. Generating the short-lived signed
-- URL is Storage-API work (createSignedUrl), which has no equivalent
-- plain-SQL primitive; that step happens in the edge function, one item
-- at a time, immediately before that item's own delivery, per the
-- approved Option C media-delivery design. This function's own output is
-- an internal shape the edge function assembles into the final wire
-- payload (schemaVersion/zolopUserId/sourceId/kind/createdAt wrapper,
-- storagePath replaced by signedUrl) — it is not the wire payload itself.
--
-- Poll content includes only aggregate response counts, never individual
-- feedback_text — matching get_poll_analytics' own established posture
-- (Task 10.8) of never exposing feedback text, even to the poll's own
-- author. Exporting it here would be a strictly larger exposure than
-- that existing precedent allows.

create or replace function public.claim_content_flywheel_export_batch()
returns table (
  feed_item_id uuid,
  kind text,
  author_id uuid,
  schema_version int,
  content jsonb,
  source_created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_batch_size constant int := 25;
  v_stale_after constant interval := interval '1 hour';
begin
  insert into public.content_flywheel_sync (feed_item_id, status, created_at, updated_at)
  select pc.id, 'pending', now(), now()
  from public.publishable_content pc
  where not exists (
    select 1 from public.content_flywheel_sync cfs where cfs.feed_item_id = pc.id
  )
  on conflict (feed_item_id) do nothing;

  return query
  with claimable as (
    select cfs.feed_item_id
    from public.content_flywheel_sync cfs
    join public.publishable_content pc on pc.id = cfs.feed_item_id
    join public.content_flywheel_credentials cred on cred.user_id = pc.author_id
    where (
      cfs.status = 'pending'
      or (cfs.status = 'in_progress' and cfs.updated_at < now() - v_stale_after)
    )
    and exists (
      select 1
      from public.consent_events ce
      where ce.user_id = pc.author_id
        and ce.consent_type = 'content_flywheel'
        and ce.granted = true
        and ce.seq = (
          select max(seq) from public.consent_events
          where user_id = pc.author_id and consent_type = 'content_flywheel'
        )
    )
    order by pc.created_at asc
    limit v_batch_size
    for update of cfs skip locked
  ),
  claimed as (
    update public.content_flywheel_sync cfs
    set status = 'in_progress', updated_at = now()
    from claimable c
    where cfs.feed_item_id = c.feed_item_id
    returning cfs.feed_item_id
  )
  select
    pc.id as feed_item_id,
    pc.kind,
    pc.author_id,
    1 as schema_version,
    case pc.kind
      when 'post' then jsonb_build_object(
        'text', p.caption,
        'media', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'mediaId', pm.id,
              'position', pm.position,
              'type', pm.media_type,
              'storagePath', pm.storage_path,
              'width', pm.width,
              'height', pm.height,
              'durationMs', pm.duration_ms
            )
            order by pm.position
          )
          from public.post_media pm
          where pm.post_id = p.id
        ), '[]'::jsonb)
      )
      when 'poll' then jsonb_build_object(
        'question', pl.question,
        'results', jsonb_build_object(
          'yes', (select count(*) from public.poll_responses pr where pr.poll_id = pl.id and pr.response = 'yes'),
          'maybe', (select count(*) from public.poll_responses pr where pr.poll_id = pl.id and pr.response = 'maybe'),
          'no', (select count(*) from public.poll_responses pr where pr.poll_id = pl.id and pr.response = 'no'),
          'feedbackCount', (select count(*) from public.poll_responses pr where pr.poll_id = pl.id and pr.response = 'feedback')
        )
      )
    end as content,
    pc.created_at as source_created_at
  from claimed cl
  join public.publishable_content pc on pc.id = cl.feed_item_id
  left join public.posts p on p.id = pc.id and pc.kind = 'post'
  left join public.polls pl on pl.id = pc.id and pc.kind = 'poll';
end;
$$;

comment on function public.claim_content_flywheel_export_batch is
  'Task 11.3 — service_role only. Backfills missing pending
   content_flywheel_sync rows from publishable_content, then atomically
   claims (for update skip locked) up to 25 rows passing all four gates
   (allow-listed, pending-or-stale, consented, credentialed), transitions
   them to in_progress, and returns their kind-specific content.
   content.media carries storagePath only, never a signed URL — the edge
   function generates that per item, immediately before delivery.';

revoke all on function public.claim_content_flywheel_export_batch() from public, anon, authenticated;

-- record_content_flywheel_export_outcome -------------------------------------
--
-- Only 'succeeded' or 'failed' are accepted — an internal/infrastructure
-- failure (decrypt failure, Vault unavailable, timeout, ambiguous
-- response) is never recorded here at all; the edge function simply does
-- not call this function for those cases, leaving the row in_progress for
-- the next run's stale-reclamation window. The where clause only matches
-- a row currently in_progress, so a duplicate or late call is a silent
-- no-op, not an error — the same idempotent-by-construction posture as
-- the rest of this schema's lifecycle tables.

create or replace function public.record_content_flywheel_export_outcome(p_feed_item_id uuid, p_outcome text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_outcome not in ('succeeded', 'failed') then
    raise exception 'record_content_flywheel_export_outcome: p_outcome must be succeeded or failed, got %', p_outcome;
  end if;

  update public.content_flywheel_sync
  set status = p_outcome, updated_at = now()
  where feed_item_id = p_feed_item_id and status = 'in_progress';
end;
$$;

comment on function public.record_content_flywheel_export_outcome is
  'Task 11.3 — service_role only. Transitions one content_flywheel_sync
   row from in_progress to a terminal succeeded/failed state. No-ops
   (does not raise) if the row is not currently in_progress, making a
   duplicate or late call idempotent. Never called at all for internal/
   infrastructure failures — those rows are left in_progress for stale
   reclamation by a later claim.';

revoke all on function public.record_content_flywheel_export_outcome(uuid, text) from public, anon, authenticated;
