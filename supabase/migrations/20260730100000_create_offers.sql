-- Zolop: Phase 14, Task 14.1/14.2 — offers
--
-- feed_items.kind's check constraint does NOT already include 'offer'
-- (unlike 'poll'/'opportunity'/'help_request', which were reserved from
-- the very first feed_items migration) — confirmed live before writing
-- this migration, not assumed from history. This is therefore a genuine
-- ALTER, and — per the architecture document's own explicit note — one
-- of the few non-purely-additive migrations in this whole schema: the
-- existing constraint is dropped and recreated with 'offer' appended,
-- not merely extended in place (Postgres has no "add a value to an
-- existing CHECK" primitive).
--
-- feed_items_community_id_kind_check (CHECK community_id IS NULL OR kind
-- = 'post') already means offers, like polls, can never carry a
-- community_id — no change needed there, offers simply join the set of
-- kinds that constraint already treats as community-decoupled.
--
-- offers mirrors opportunities' exact shape (id/author_id/title/
-- description, composite FK back to feed_items, self-or-visible SELECT,
-- self-only INSERT via create_feed_listing, no UPDATE/DELETE policy)
-- with two deliberate differences, both approved architecture:
--
-- 1. No link_url. Internally-listed (Task 14's own resolved naming,
--    §1 of the architecture review) means an offer is self-contained
--    within Zolop, never a pointer to something hosted elsewhere —
--    unlike opportunities/help_requests, which do link out.
--
-- 2. A status column (active/archived), which no other listing kind in
--    this schema has — mirroring action_plans.status's own precedent of
--    a kind-specific business-state column kept separate from feed_
--    items.status (which stays a visibility/moderation concern:
--    published/deleted/flagged). Archiving is reversible
--    (active <-> archived) and is the ONE post-creation mutation an
--    offer's own author can make — see set_offer_status
--    (20260730130000) for the full statement of this: that RPC is the
--    SOLE permitted mutation path onto an offer after creation. Title
--    and description are immutable for the lifetime of this phase —
--    editing is explicitly out of scope for Phase 14, not permanently
--    forbidden; a future phase may introduce controlled editing if a
--    real need appears, but nothing in this migration or any Phase 14
--    object provides a path to it today.
--
-- No image column, no price/quantity/any commerce field — monetisation
-- remains explicitly out of scope throughout this roadmap, and Phase
-- 14's own eight-task scope never asked for a transactable listing, only
-- a discoverable, internally-matched one.

alter table public.feed_items
  drop constraint feed_items_kind_check;

alter table public.feed_items
  add constraint feed_items_kind_check
  check (kind = any (array['post', 'poll', 'opportunity', 'help_request', 'progress_update', 'recommendation', 'offer']));

create table public.offers (
  id uuid primary key,
  author_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text not null check (char_length(description) between 1 and 2200),
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  constraint offers_id_author_id_key unique (id, author_id),
  constraint offers_feed_item_fk
    foreign key (id, author_id) references public.feed_items (id, author_id) on delete cascade
);

comment on table public.offers is
  'feed_items detail table for kind = offer (Task 14.1). Internally-
   listed — no link_url, unlike opportunities/help_requests. status
   (active/archived) is the sole mutable field, changed only via
   set_offer_status (20260730130000), which is the sole permitted
   post-creation mutation path for an offer during Phase 14 — title and
   description are immutable for the lifetime of this phase (editing is
   out of scope, not permanently forbidden; see this migration''s own
   header comment). No delete policy — archive, never remove.';

alter table public.offers enable row level security;

create policy "Users can read visible offers"
on public.offers
for select
to authenticated
using (
  exists (
    select 1 from public.feed_items fi
    where fi.id = offers.id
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

-- Reachable only via create_feed_listing (20260730120000), which inserts
-- into feed_items first, in the same transaction, before this row —
-- checked against the already-inserted feed_items row exactly like
-- polls' own INSERT policy already does, since offers has no local
-- author_id-independent path of its own to verify against.
create policy "Users can insert their own offers"
on public.offers
for insert
to authenticated
with check (
  exists (
    select 1 from public.feed_items fi
    where fi.id = offers.id and fi.author_id = auth.uid()
  )
);

-- No UPDATE policy here at all — status changes go through
-- set_offer_status (a SECURITY INVOKER RPC, still gated by this table's
-- own RLS underneath it), never a direct client UPDATE grant. No DELETE
-- policy — matching every other listing kind's immutable-once-posted
-- posture.
revoke all on public.offers from public, anon, authenticated, service_role;
grant select, insert on public.offers to authenticated;
