-- Zolop: Opportunity Feed — Recommendation (third item kind)
--
-- recommendations is a feed_items detail table, following the exact
-- pattern progress_updates already established: id = feed_items.id,
-- composite FK back to feed_items (id, author_id) so a mismatched author
-- is structurally impossible. Unlike Progress Update, Recommendation is a
-- discoverable kind by default (visibility='discoverable', set in the
-- create_recommendation RPC, not here) — the first kind to actually
-- exercise the discoverable-tier relevance matching in
-- feed_items_is_visible_to() since Phase 1.
--
-- No user_goal_id: a recommendation targets a goal *category* (who it's
-- useful for), not the author's own specific goal instance, so there is no
-- goal row to link or validate ownership against. goal_category itself is
-- not duplicated onto this table — like Progress Update, it lives only on
-- feed_items.goal_category (the ranking-relevant column), set directly
-- from the composer's selection by the RPC.
--
-- image_path/image_width/image_height are plain nullable columns here
-- rather than a separate media table — MVP scope is exactly one optional
-- image (no carousel, no video), so a dedicated media table would be
-- premature.

alter table public.feed_items
  drop constraint feed_items_kind_check,
  add constraint feed_items_kind_check
    check (kind in ('post', 'poll', 'opportunity', 'help_request', 'progress_update', 'recommendation'));

create table public.recommendations (
  id uuid primary key,
  author_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  reason text not null check (char_length(reason) between 1 and 2200),
  link_url text,
  image_path text,
  image_width integer,
  image_height integer,
  created_at timestamptz not null default now(),
  constraint recommendations_id_author_id_key unique (id, author_id),
  constraint recommendations_feed_item_fk
    foreign key (id, author_id) references public.feed_items (id, author_id) on delete cascade
);

comment on table public.recommendations is
  'feed_items detail table for kind = recommendation. Immutable once
   posted (no update policy), same posture as progress_updates. No
   user_goal_id — see this migration''s header comment for why goal_category
   is a direct author selection here, not derived from a linked goal.';

alter table public.recommendations enable row level security;

create policy "Users can read visible recommendations"
on public.recommendations
for select
to authenticated
using (
  author_id = auth.uid()
  or exists (
    select 1 from public.feed_items fi
    where fi.id = recommendations.id
      and fi.status = 'published'
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category,
        fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language
      )
  )
);

create policy "Users can insert their own recommendations"
on public.recommendations
for insert
to authenticated
with check (author_id = auth.uid());

-- No update policy: immutable once posted. No delete policy: retired via
-- feed_items.status = 'deleted', consistent with posts/progress_updates.

grant select, insert on public.recommendations to authenticated;
