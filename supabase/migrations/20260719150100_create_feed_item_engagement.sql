-- Zolop: Opportunity Feed — generic cross-kind engagement
--
-- feed_item_bookmarks and feed_item_comments are deliberately generic —
-- scoped to feed_items, not to progress_updates specifically — so the
-- next kind that needs bookmark/comment reuses these directly rather than
-- getting its own tables. posts keeps using its existing dedicated
-- likes/bookmarks/comments tables unchanged; these are additive, not a
-- migration of that data.
--
-- No counter column and no trigger on feed_item_bookmarks: bookmark
-- *count* is never rendered anywhere in this app (EngagementRow already
-- shows only a filled/outline toggle icon for posts, no number), so there
-- is nothing to denormalize. Only the caller's own bookmarked state is
-- ever read (a LEFT JOIN filtered to auth.uid(), same as posts.bookmarks
-- already does in get_home_feed).

create table public.feed_item_bookmarks (
  feed_item_id uuid not null references public.feed_items (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (feed_item_id, user_id)
);

comment on table public.feed_item_bookmarks is
  'Generic, cross-kind bookmark — reused by every feed_items kind that
   wants one, not progress-update-specific. No counter column: bookmark
   count is never displayed anywhere, only the caller''s own state.';

alter table public.feed_item_bookmarks enable row level security;

create policy "Users can read their own feed item bookmarks"
on public.feed_item_bookmarks
for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can bookmark visible feed items"
on public.feed_item_bookmarks
for insert
to authenticated
with check (
  auth.uid() = user_id
  and exists (
    select 1 from public.feed_items fi
    where fi.id = feed_item_bookmarks.feed_item_id
      and fi.status = 'published'
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category,
        fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language
      )
  )
);

create policy "Users can remove their own feed item bookmarks"
on public.feed_item_bookmarks
for delete
to authenticated
using (auth.uid() = user_id);

grant select, insert, delete on public.feed_item_bookmarks to authenticated;

-- feed_item_comments ------------------------------------------------------
--
-- Schema-stubbed exactly like posts.comments was: ships now so a feed
-- payload's comment_count is a real (if always-zero, for now) live count,
-- never a placeholder — no thread UI in this phase.

create table public.feed_item_comments (
  id uuid primary key default gen_random_uuid(),
  feed_item_id uuid not null references public.feed_items (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2200),
  status text not null default 'published' check (status in ('published', 'deleted')),
  seq bigint generated always as identity,
  created_at timestamptz not null default now()
);

comment on table public.feed_item_comments is
  'Generic, cross-kind comment — schema-stubbed ahead of any thread UI,
   same reasoning posts.comments already established. seq orders
   deterministically alongside created_at.';

create index feed_item_comments_feed_item_id_idx on public.feed_item_comments (feed_item_id, seq);

alter table public.feed_item_comments enable row level security;

create policy "Users can read comments on visible feed items"
on public.feed_item_comments
for select
to authenticated
using (
  exists (
    select 1 from public.feed_items fi
    where fi.id = feed_item_comments.feed_item_id
      and fi.status = 'published'
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category,
        fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language
      )
  )
);

create policy "Users can comment on visible feed items"
on public.feed_item_comments
for insert
to authenticated
with check (
  author_id = auth.uid()
  and exists (
    select 1 from public.feed_items fi
    where fi.id = feed_item_comments.feed_item_id
      and fi.status = 'published'
      and public.feed_items_is_visible_to(
        fi.author_id, fi.visibility, fi.status, fi.goal_category,
        fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language
      )
  )
);

create policy "Users can soft-delete their own feed item comments"
on public.feed_item_comments
for update
to authenticated
using (author_id = auth.uid())
with check (author_id = auth.uid());

grant select, insert on public.feed_item_comments to authenticated;
grant update (status) on public.feed_item_comments to authenticated;
