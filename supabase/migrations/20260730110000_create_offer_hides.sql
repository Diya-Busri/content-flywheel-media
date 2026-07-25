-- Zolop: Phase 14, Task 14.5 — offer_hides (the "Hide" half of Save/Hide)
--
-- Deliberately offer-scoped, not a generic cross-kind "hides" table —
-- unlike feed_item_bookmarks (already generic since Phase 1, reused here
-- unchanged for "Save"), no other kind has ever asked for a hide
-- mechanism, and building one generically now would be exactly the kind
-- of ahead-of-actual-need schema this project has consistently avoided
-- (the same reasoning app_events vs. progress_events already went
-- through in Phase 12). Narrowly scoped now, matching community_members/
-- is_community_muted's own precedent of a kind-specific mechanism, not a
-- speculative general one.
--
-- Reversible, per-user, existence-of-row-is-the-fact — same shape as
-- feed_item_bookmarks, self-scoped RLS, no RPC needed (a plain INSERT
-- hides, a plain DELETE unhides, both already gated by this table's own
-- RLS). Excluded from feed delivery only (get_opportunity_feed's offer
-- arm, 20260730140000) — never from search, matching community mute's
-- own established "suppresses passive delivery, not deliberate
-- retrieval" distinction (Task 9.6). Zolop has no offer search arm this
-- phase at all, so this distinction is currently moot in practice, but
-- the exclusion clause's placement (inside the feed arm's own candidate
-- filter, not a separate surface-level check) is what keeps it correct
-- if that ever changes.

create table public.offer_hides (
  offer_id uuid not null references public.feed_items (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (offer_id, user_id)
);

comment on table public.offer_hides is
  'Task 14.5 — reversible, per-user "hide" state for offers. Existence of
   the row is the fact itself, mirroring community_members'' own
   convention. Excluded from get_opportunity_feed''s offer arm only
   (20260730140000) — no search arm exists this phase for it to also be
   excluded from.';

alter table public.offer_hides enable row level security;

create policy "Users can read their own offer hides"
on public.offer_hides
for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can hide an offer they can see"
on public.offer_hides
for insert
to authenticated
with check (
  auth.uid() = user_id
  and exists (
    select 1 from public.feed_items fi
    where fi.id = offer_hides.offer_id
      and fi.kind = 'offer'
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

create policy "Users can unhide their own hidden offer"
on public.offer_hides
for delete
to authenticated
using (auth.uid() = user_id);

revoke all on public.offer_hides from public, anon, authenticated, service_role;
grant select, insert, delete on public.offer_hides to authenticated;
