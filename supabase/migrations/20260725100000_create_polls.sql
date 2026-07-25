-- Zolop: Phase 10, Task 10.1 — activate the reserved `poll` kind
--
-- feed_items.kind's check constraint has included 'poll' since the very
-- first migration (20260719140000) — no ALTER on that constraint is
-- needed here. This task closes the gap between that reservation and an
-- actual detail table, exactly as opportunities/help_requests did for
-- their own kinds in Phase 6, mirroring their same shape: composite
-- ownership via feed_items, self-or-visible SELECT, self-only INSERT, no
-- UPDATE/DELETE (immutable once posted).
--
-- Persistence only, per the approved plan — no creation RPC in this
-- task (deferred to whichever future task first makes poll creation
-- functionally complete, avoiding a signature revision here that would
-- immediately need a second one once the response model/media land), no
-- response model (10.2), no media (10.3), no feed-RPC integration (10.4),
-- no community_id (Phase 10 planning: polls remain globally visible,
-- decoupled from community membership), no lifecycle/status column (no
-- speculative schema — 10.7 adds whatever it needs in its own dedicated
-- migration), and feed_items_is_visible_to itself is not modified.
--
-- Deliberately no local author_id column, unlike every other feed_items-
-- backed kind so far (posts/progress_updates/recommendations/
-- opportunities/help_requests all duplicate it for a composite FK's
-- ownership-integrity guarantee). That guarantee exists to prevent two
-- independently-writable author_id columns from drifting apart — a risk
-- that cannot occur here, since there is only one author_id column
-- anywhere for a poll (feed_items.author_id). The FK is therefore a
-- plain single-column reference, not composite, and both RLS policies
-- below read authorship from the joined feed_items row instead of a
-- locally duplicated column.

create table public.polls (
  id uuid primary key,
  question text not null check (char_length(question) between 1 and 120),
  created_at timestamptz not null default now(),
  constraint polls_feed_item_fk foreign key (id) references public.feed_items (id) on delete cascade
);

comment on table public.polls is
  'feed_items detail table for kind = poll (Task 10.1). Immutable once
   posted (no update policy), same posture as opportunities/help_requests/
   recommendations/progress_updates. Deliberately has no author_id column
   of its own — ownership is read from feed_items.author_id via the join
   in both RLS policies below, not duplicated. No community_id (polls are
   globally visible, decoupled from community membership per Phase 10
   planning), no response/media/lifecycle columns (all deferred to their
   own later tasks), no creation RPC exists yet.';

alter table public.polls enable row level security;

create policy "Users can read visible polls"
on public.polls
for select
to authenticated
using (
  exists (
    select 1 from public.feed_items fi
    where fi.id = polls.id
      and (
        fi.author_id = auth.uid()
        or (
          fi.status = 'published'
          and public.feed_items_is_visible_to(
            fi.author_id, fi.visibility, fi.status, fi.goal_category,
            fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language, fi.community_id
          )
        )
      )
  )
);

-- Unreachable until a future task's creation RPC actually inserts through
-- it (no RPC exists yet, by this task's own approved scope) — defined now
-- regardless, matching Task 9.1/9.2's own precedent of shipping full RLS
-- posture ahead of the RPC that will use it. Checks the already-inserted
-- feed_items row rather than the incoming polls row's own column, since
-- there is no local author_id to check directly — this only resolves
-- correctly because a future create_poll-style RPC will insert into
-- feed_items first, in the same transaction, before inserting into polls.
create policy "Users can insert their own polls"
on public.polls
for insert
to authenticated
with check (
  exists (
    select 1 from public.feed_items fi
    where fi.id = polls.id and fi.author_id = auth.uid()
  )
);

-- The revoke must include authenticated, not just public/anon — Supabase
-- auto-grants ALL PRIVILEGES to authenticated (and anon) at table-creation
-- time independent of any explicit grant statement, confirmed live during
-- this task's own verification (an initial revoke covering only public/
-- anon still left authenticated with update/delete). Matches Task 9.1's
-- own communities migration precedent exactly: revoke everything from all
-- three, then grant back only what's actually needed.
revoke all on public.polls from public, anon, authenticated;
grant select, insert on public.polls to authenticated;
