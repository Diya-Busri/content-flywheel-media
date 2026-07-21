-- Zolop: Phase 9, Task 9.7 — emit a progress_events row on acknowledgment
--
-- Extends Task 9.1's instrumentation with a second event_type. The check
-- constraint was deliberately scoped to exactly one value in Task 9.1
-- ("extending it is that task's migration to write, not a placeholder
-- reserved here") — this is that migration.
--
-- Attributed to auth.uid() at the moment acknowledge_comment's UPDATE
-- runs — i.e. the feed item's author, the person who performed the
-- acknowledging action — not the comment's own author. This mirrors
-- Task 9.1's own precedent exactly: progress_update_created is logged
-- against whoever performed the insert, not some other party the row
-- relates to. There's a real alternative reading (credit the commenter,
-- who did the actual helping, toward their own reputation) that a future
-- phase might want instead — noted here deliberately so it isn't lost,
-- not applied, since it would be a second, different event_type/design
-- question rather than a Task 9.7 change.
--
-- feed_item_id stores the *parent* feed item's id, not the comment's own
-- id — progress_events.feed_item_id has a hard FK to feed_items(id), and
-- feed_item_comments.id lives in a completely different id space, so the
-- comment's own id could never satisfy that constraint. This also mirrors
-- Task 9.1: the event is about "something that happened on this feed
-- item", not a pointer to every possible row involved.
--
-- Guarded on a genuine null-to-non-null transition (old.acknowledged_at
-- is null and new.acknowledged_at is not null), checked inside the
-- trigger function body — not a trigger-level WHEN clause, matching
-- Task 9.1's own stated reasoning ("no other trigger in this schema uses
-- WHEN"). This is what makes every duplicate-risk case a correct no-op:
-- acknowledge_comment's own idempotent `coalesce(acknowledged_at, now())`
-- on an already-acknowledged row leaves old = new, so the guard is
-- false and nothing double-logs; unacknowledging (non-null -> null) also
-- leaves the guard false, so removing a mark never fires this trigger
-- either — matching progress_events' append-only, no-deletion posture,
-- the event stays a permanent record of something that genuinely
-- happened even if the comment is later un-marked. A later re-
-- acknowledgment (null -> non-null again) correctly logs a second,
-- distinct event — a second real occurrence of the same action, not a
-- duplicate of the first.

alter table public.progress_events drop constraint progress_events_event_type_check;

alter table public.progress_events add constraint progress_events_event_type_check
  check (event_type in ('progress_update_created', 'comment_acknowledged'));

create or replace function public.progress_events_on_comment_acknowledged()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.acknowledged_at is null and new.acknowledged_at is not null then
    insert into public.progress_events (user_id, event_type, feed_item_id)
    values (auth.uid(), 'comment_acknowledged', new.feed_item_id);
  end if;
  return new;
end;
$$;

comment on function public.progress_events_on_comment_acknowledged is
  'Logs exactly one comment_acknowledged event per genuine null -> non-null
   transition of feed_item_comments.acknowledged_at. Idempotent
   re-acknowledgment and unacknowledgment both correctly produce no new
   row — see this migration''s header for why.';

create trigger feed_item_comments_log_acknowledgment_event
after update on public.feed_item_comments
for each row execute function public.progress_events_on_comment_acknowledged();
