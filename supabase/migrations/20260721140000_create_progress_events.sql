-- Zolop: Phase 9, Task 9.1 — progress-event instrumentation
--
-- The measurement layer Phase 9's hypothesis test depends on, not a
-- user-facing feature. No analytics/event infrastructure exists anywhere
-- else in this schema — this is a from-scratch addition, not an
-- extension of something else.
--
-- Append-only, trigger-authored only, same posture as notifications:
-- security definer trigger writes every row (bump_post_counter/
-- notifications_on_new_follow's class of justification — the caller has
-- no insert grant on this table at all), a self-only SELECT policy lets a
-- user read their own rows (mirroring notifications' "Recipients can
-- read their own notifications" policy), and — applying the lesson from
-- fix_blocks_anon_select_grant.sql directly instead of needing a
-- follow-up migration this time — every grant anon/public would
-- otherwise be auto-handed at creation time is revoked in this same
-- migration.
--
-- event_type is deliberately scoped to exactly what Task 9.1 needs.
-- Task 9.7 (comment acknowledgment events) is later Phase 9 work, not
-- this task's to anticipate — extending this check constraint is that
-- task's migration to write, not a placeholder value reserved here.
--
-- Attached to feed_items' insert (not progress_updates') because
-- feed_items already carries author_id directly and is the canonical
-- envelope every other cross-kind mechanism in this schema is keyed
-- through — see create_progress_update, which inserts a feed_items row
-- with kind='progress_update' and the same id as the progress_updates
-- row it accompanies, giving this trigger everything it needs (id,
-- author_id, kind) from the one row it fires on.

create table public.progress_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  event_type text not null check (event_type in ('progress_update_created')),
  feed_item_id uuid references public.feed_items (id) on delete cascade,
  seq bigint generated always as identity,
  created_at timestamptz not null default now()
);

comment on table public.progress_events is
  'Append-only log of defined "progress action" events, the numerator
   half of Phase 9''s north-star proxy metric (the denominator/baseline
   half — entertainment engagement on post-kind items — is derived from
   existing likes/feed_item_comments, not stored here). No client insert
   path: every row is trigger-authored. Internal instrumentation, not a
   user-facing activity feed, though a user can read their own rows.';

create index progress_events_user_seq_idx on public.progress_events (user_id, seq desc);

alter table public.progress_events enable row level security;

create policy "Users can read their own progress events"
on public.progress_events
for select
to authenticated
using (auth.uid() = user_id);

-- No insert/update/delete policy for any client role — every row comes
-- from the security definer trigger below, the same "zero client write
-- path" posture notifications already has.

grant select on public.progress_events to authenticated;
revoke insert, update, delete on public.progress_events from authenticated, anon, public;
revoke select on public.progress_events from anon, public;

-- progress_events_on_new_progress_update -------------------------------------
--
-- Fires on every feed_items insert; only acts when kind='progress_update'
-- — matching this codebase's existing convention of checking the
-- condition inside the trigger function body rather than a trigger-level
-- WHEN clause (no other trigger in this schema uses WHEN).

create or replace function public.progress_events_on_new_progress_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.kind = 'progress_update' then
    insert into public.progress_events (user_id, event_type, feed_item_id)
    values (new.author_id, 'progress_update_created', new.id);
  end if;
  return new;
end;
$$;

comment on function public.progress_events_on_new_progress_update is
  'Logs exactly one progress_update_created event per feed_items row
   inserted with kind=''progress_update''. security definer — the caller
   (create_progress_update, running as the authenticated user) has no
   insert grant on progress_events at all.';

create trigger feed_items_log_progress_update_event
after insert on public.feed_items
for each row execute function public.progress_events_on_new_progress_update();
