-- Zolop: Year 1 Phase 6 (Task 6.4) — emit a progress_events row when an
-- action-plan item is completed.
--
-- Extends Task 9.1's instrumentation with a third event_type, following
-- Task 9.7's (comment_acknowledged) exact mechanism: drop + recreate the
-- check constraint, preserving every value already accepted live
-- (progress_update_created, comment_acknowledged — confirmed via
-- pg_get_constraintdef against the remote database before writing this,
-- not reconstructed from memory) and adding exactly one new value.
--
-- Trigger-based, on action_plan_items' own UPDATE — decoupled from
-- set_action_plan_item_completion's own body, the same design Task 9.7
-- used for feed_item_comments rather than inlining the insert into
-- acknowledge_comment. Fires regardless of which future write path might
-- ever update completed_at, not just today's one RPC.
--
-- Guarded on a genuine null -> non-null transition of completed_at,
-- checked inside the trigger function body (old.completed_at is null and
-- new.completed_at is not null) — identical guard shape to Task 9.7's
-- comment_acknowledged trigger, and correct for the same reason:
-- set_action_plan_item_completion unconditionally rewrites completed_at
-- to a fresh now() on every call when p_is_complete is true, so a
-- same-value repeat call still leaves old.completed_at non-null ->
-- new.completed_at non-null, and the guard's "old is null" half is false,
-- correctly producing no duplicate event. Uncompleting (non-null -> null)
-- also leaves the guard false, so un-completing an item never fires this
-- trigger either — matching progress_events' append-only, no-deletion
-- posture: the event stays a permanent record of something that
-- genuinely happened, even if the item is later un-marked. A later
-- re-completion (null -> non-null again) correctly logs a second,
-- distinct event, a second real occurrence of the same action.
-- generate_action_plan's regeneration only ever inserts fresh rows with
-- completed_at already null — never an UPDATE — so this AFTER UPDATE
-- trigger cannot fire from regeneration at all.
--
-- user_id is read from NEW.user_id, not auth.uid() — a deliberate
-- divergence from Task 9.7, which needed auth.uid() because a comment's
-- acknowledger can differ from the comment's own author. Here,
-- action_plan_items.user_id unambiguously *is* the person completing
-- their own item: it is structurally guaranteed equal to the caller by
-- the table's own composite-FK ownership chain
-- (action_plan_items -> action_plans -> user_goals, each link enforced
-- by a composite foreign key) and further enforced at the only write
-- path by set_action_plan_item_completion's own
-- "where id = ... and user_id = auth.uid()" clause. Reading the row's
-- own already-validated column, rather than re-deriving from session
-- state inside the trigger, is both simpler and never trusts a
-- client-supplied identifier — no parameter of this trigger function is
-- ever caller-controlled.
--
-- feed_item_id is left NULL for this event type — action plans have no
-- feed_items envelope row at all (they are not a feed_items kind), and
-- the column is already nullable. This event carries no reference to
-- which specific item or goal was completed, only that a "progress
-- action" occurred — sufficient for Task 9.1's stated purpose (the
-- north-star proxy metric's numerator), not a detailed audit record.
-- Accepted explicitly as this event's scope for Year 1.
--
-- core_loop_engagement_by_cohort (Task 9.3) requires no migration change:
-- its progress_totals CTE is "select user_id, count(*) ... from
-- progress_events group by user_id" with no event_type filter, so it
-- already counts every event type generically and will reflect this new
-- one automatically — confirmed by inspection, verified empirically in
-- this task's own verification report.

alter table public.progress_events drop constraint progress_events_event_type_check;

alter table public.progress_events add constraint progress_events_event_type_check
  check (event_type in ('progress_update_created', 'comment_acknowledged', 'action_plan_item_completed'));

create or replace function public.progress_events_on_action_plan_item_completed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.completed_at is null and new.completed_at is not null then
    insert into public.progress_events (user_id, event_type, feed_item_id)
    values (new.user_id, 'action_plan_item_completed', null);
  end if;
  return new;
end;
$$;

comment on function public.progress_events_on_action_plan_item_completed is
  'Logs exactly one action_plan_item_completed event per genuine
   null -> non-null transition of action_plan_items.completed_at.
   Idempotent re-completion (already-complete, called again with the same
   value) and uncompletion both correctly produce no new row — see this
   migration''s header for why. security definer because the caller
   (set_action_plan_item_completion, running as the authenticated user)
   has no insert grant on progress_events at all; only reachable via the
   trigger below, never callable directly.';

-- Only reachable through the trigger — same posture as every other
-- progress_events-writing trigger function in this schema (Task 9.1's
-- progress_events_on_new_progress_update, Task 9.7's
-- progress_events_on_comment_acknowledged), neither of which grants
-- direct execute to any client role either.
revoke execute on function public.progress_events_on_action_plan_item_completed() from public;
revoke execute on function public.progress_events_on_action_plan_item_completed() from anon;
revoke execute on function public.progress_events_on_action_plan_item_completed() from authenticated;

create trigger action_plan_items_log_completion_event
after update on public.action_plan_items
for each row execute function public.progress_events_on_action_plan_item_completed();
