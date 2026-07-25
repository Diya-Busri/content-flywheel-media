-- Zolop: Phase 11, Task 11.3 — fix claim_content_flywheel_export_batch
-- variable/column name collision
--
-- Found during this task's own rollback-safe verification (not caught by
-- migration application itself, since CREATE OR REPLACE FUNCTION succeeds
-- regardless — this is a runtime PL/pgSQL error, only surfaced by actually
-- calling the function). The function's own `returns table (feed_item_id
-- uuid, ...)` clause implicitly declares feed_item_id as a PL/pgSQL
-- variable; the backfill statement's `on conflict (feed_item_id)` clause
-- is then ambiguous between that variable and content_flywheel_sync's own
-- feed_item_id column, and Postgres refuses to guess.
--
-- Fixed with the standard #variable_conflict use_column pragma — inside
-- this function body, an unqualified name matching both a declared
-- variable and a column resolves to the column, matching ordinary SQL
-- semantics and leaving every already-qualified reference elsewhere in
-- the body (pc.id, cfs.feed_item_id, etc.) unaffected. No behavioural
-- change beyond fixing the crash; the function's signature, grants, and
-- comment are unchanged from 20260726160000.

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
#variable_conflict use_column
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
   function generates that per item, immediately before delivery.
   #variable_conflict use_column (20260726180000) resolves the OUT
   parameter/column name collision on feed_item_id.';

-- CREATE OR REPLACE FUNCTION does not reset grants, but re-stating the
-- revoke here is harmless and keeps this migration self-contained/
-- independently readable rather than relying on 20260726160000's own
-- revoke still being in effect.
revoke all on function public.claim_content_flywheel_export_batch() from public, anon, authenticated;
