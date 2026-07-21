-- Zolop: Phase 6 — Opportunities & Help Requests (two separate detail tables)
--
-- feed_items.kind's check constraint has included 'opportunity' and
-- 'help_request' since the very first migration (20260719140000) — no
-- ALTER on that constraint is needed here.
--
-- Deliberately TWO separate tables, not one shared "listings" table, even
-- though their columns are identical today: an explicit product decision
-- that these kinds are expected to diverge (different required fields,
-- different validation) without needing another structural migration when
-- that happens. Both mirror recommendations' exact shape and RLS posture
-- (composite FK back to feed_items, self-or-visible SELECT, self-only
-- INSERT, no UPDATE/DELETE — immutable once posted). No image column on
-- either — out of scope for this phase, unlike Recommendation.
--
-- visibility is NOT hardcoded by these tables (it lives on feed_items, set
-- by the caller in create_feed_listing) — Opportunity/Help Request are the
-- first kinds where the author actually chooses network vs. discoverable
-- at creation time, per feed_items' own original design comment.

create table public.opportunities (
  id uuid primary key,
  author_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text not null check (char_length(description) between 1 and 2200),
  link_url text,
  created_at timestamptz not null default now(),
  constraint opportunities_id_author_id_key unique (id, author_id),
  constraint opportunities_feed_item_fk
    foreign key (id, author_id) references public.feed_items (id, author_id) on delete cascade
);

comment on table public.opportunities is
  'feed_items detail table for kind = opportunity. Immutable once posted
   (no update policy), same posture as recommendations/progress_updates.
   Deliberately a separate table from help_requests, not a shared one —
   see this migration''s header comment.';

alter table public.opportunities enable row level security;

create policy "Users can read visible opportunities"
on public.opportunities
for select
to authenticated
using (
  author_id = auth.uid()
  or exists (
    select 1 from public.feed_items fi
    where fi.id = opportunities.id
      and fi.status = 'published'
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category,
        fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language
      )
  )
);

create policy "Users can insert their own opportunities"
on public.opportunities
for insert
to authenticated
with check (author_id = auth.uid());

grant select, insert on public.opportunities to authenticated;

create table public.help_requests (
  id uuid primary key,
  author_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text not null check (char_length(description) between 1 and 2200),
  link_url text,
  created_at timestamptz not null default now(),
  constraint help_requests_id_author_id_key unique (id, author_id),
  constraint help_requests_feed_item_fk
    foreign key (id, author_id) references public.feed_items (id, author_id) on delete cascade
);

comment on table public.help_requests is
  'feed_items detail table for kind = help_request. Immutable once posted
   (no update policy), same posture as opportunities/recommendations/
   progress_updates. Deliberately a separate table from opportunities, not
   a shared one — see this migration''s header comment.';

alter table public.help_requests enable row level security;

create policy "Users can read visible help requests"
on public.help_requests
for select
to authenticated
using (
  author_id = auth.uid()
  or exists (
    select 1 from public.feed_items fi
    where fi.id = help_requests.id
      and fi.status = 'published'
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category,
        fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language
      )
  )
);

create policy "Users can insert their own help requests"
on public.help_requests
for insert
to authenticated
with check (author_id = auth.uid());

grant select, insert on public.help_requests to authenticated;
