-- Zolop: Home Feed (Phase 1) — likes and bookmarks
--
-- Identical shape and RLS posture; existence of a row is the like/bookmark
-- itself, there is no separate boolean to flip. No composite ownership FK
-- here — unlike post_media, a like's user_id (the liker) has no required
-- relationship to the post's author, so the composite-FK-for-ownership
-- pattern genuinely doesn't apply.
--
-- SELECT is self-only: the "who liked/bookmarked this" list is not
-- exposed at this stage, only the denormalized posts.like_count /
-- posts.bookmark_count are public (via the posts table itself). DELETE is
-- allowed (unlike/unsave) — the same live-reversible-state reasoning as
-- follows, not history that must be preserved.

create table public.likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

comment on table public.likes is
  'One row per (post, user) like. posts.like_count is the public-facing
   total, maintained by a trigger — see
   20260719130400_create_post_counters_and_feed_rpc.sql.';

create index likes_user_id_idx on public.likes (user_id);

alter table public.likes enable row level security;

create policy "Users can read their own likes"
on public.likes
for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can like visible posts"
on public.likes
for insert
to authenticated
with check (
  auth.uid() = user_id
  and exists (
    select 1 from public.posts p
    where p.id = likes.post_id and p.status = 'published' and public.post_is_visible_to(p.author_id)
  )
);

create policy "Users can remove their own likes"
on public.likes
for delete
to authenticated
using (auth.uid() = user_id);

grant select, insert, delete on public.likes to authenticated;

-- bookmarks -----------------------------------------------------------------

create table public.bookmarks (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

comment on table public.bookmarks is
  'One row per (post, user) bookmark. Same shape and RLS posture as likes
   — see that table''s comment.';

create index bookmarks_user_id_idx on public.bookmarks (user_id);

alter table public.bookmarks enable row level security;

create policy "Users can read their own bookmarks"
on public.bookmarks
for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can bookmark visible posts"
on public.bookmarks
for insert
to authenticated
with check (
  auth.uid() = user_id
  and exists (
    select 1 from public.posts p
    where p.id = bookmarks.post_id and p.status = 'published' and public.post_is_visible_to(p.author_id)
  )
);

create policy "Users can remove their own bookmarks"
on public.bookmarks
for delete
to authenticated
using (auth.uid() = user_id);

grant select, insert, delete on public.bookmarks to authenticated;
