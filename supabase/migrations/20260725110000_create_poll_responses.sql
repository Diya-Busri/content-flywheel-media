-- Zolop: Phase 10, Task 10.2 — fixed-response poll model
--
-- Persistence only, per the approved plan — no RPC in this task,
-- deferred until the first task where responding becomes functionally
-- usable (mirroring Task 10.1's own deferral of create_poll, for the
-- same reason: avoid building a write path nothing can reach yet).
--
-- One response per user per poll, existence-of-row-is-the-fact-itself,
-- the same convention community_members (Task 9.2) already uses for
-- membership — composite primary key (poll_id, user_id), no separate
-- uniqueness constraint needed. Four fixed response values (Yes/Maybe/
-- No/Feedback), enforced by a plain check constraint — not a per-poll
-- configurable options table, since the roadmap's own "fixed-response"
-- framing and Phase 9's own §4C ("A Yes/Maybe/Feedback response...")
-- both treat these as one universal, non-configurable set. feedback_text
-- exists only for the 'feedback' response, enforced by its own check
-- constraint at the database layer, not left to client discipline.
-- Immutable once cast (no update policy), matching the default posture
-- of every other content-interaction table in this schema.
--
-- Locked visibility model (approved): a responder may read their own
-- response; a poll's own author (read via the same feed_items join
-- Task 10.1's own polls policies already use — poll_responses has no
-- local author_id to compare against, same reasoning as polls itself)
-- may read every response to their poll; nobody else has any access to
-- individual response rows. Future aggregate-only analytics (Task 10.8)
-- are a deliberately separate concern this task does not build.

create table public.poll_responses (
  poll_id uuid not null references public.polls (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  response text not null check (response in ('yes', 'maybe', 'no', 'feedback')),
  feedback_text text,
  created_at timestamptz not null default now(),
  primary key (poll_id, user_id),
  constraint poll_responses_feedback_text_consistency check (
    case response
      when 'feedback' then feedback_text is not null and char_length(trim(feedback_text)) between 1 and 2200
      else feedback_text is null
    end
  )
);

comment on table public.poll_responses is
  'One response per user per poll (Task 10.2) — existence of the row is
   the response itself, the same convention community_members uses for
   membership. Fixed response set only (yes/maybe/no/feedback), feedback_
   text required and length-bounded only when response = ''feedback''.
   Immutable once cast — no update policy. Locked visibility: readable
   only by the responder themselves or the poll''s own author (via the
   feed_items join, since this table has no local author_id); nobody
   else has direct access to individual rows. No creation RPC exists
   yet — write access is fully gated by this table''s own INSERT policy
   until a future task adds one.';

alter table public.poll_responses enable row level security;

create policy "Users can read their own response or responses to their own poll"
on public.poll_responses
for select
to authenticated
using (
  user_id = auth.uid()
  or exists (
    select 1 from public.feed_items fi
    where fi.id = poll_responses.poll_id and fi.author_id = auth.uid()
  )
);

-- Only your own response, and only to a poll you can actually see —
-- reusing feed_items_is_visible_to exactly as polls' own INSERT policy
-- does (Task 10.1), unmodified. This is what makes a blocked pair or a
-- not-otherwise-visible poll structurally unreachable for a response,
-- with no separate blocking-awareness logic needed here at all.
create policy "Users can insert their own response to a visible poll"
on public.poll_responses
for insert
to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1 from public.feed_items fi
    where fi.id = poll_responses.poll_id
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

-- Both the anon and authenticated revokes are required, not just the
-- grant — confirmed live during Task 10.1's own verification that
-- Supabase auto-grants ALL PRIVILEGES to both roles at table-creation
-- time, independent of any explicit grant statement.
revoke all on public.poll_responses from public, anon, authenticated;
grant select, insert on public.poll_responses to authenticated;
