-- Zolop: Home Feed (Phase 1) — comments and reposts
--
-- Schema-stubbed ahead of any thread/repost UI (see the Home Feed
-- architecture plan) so posts.comment_count / posts.repost_count are real
-- counters from day one, never a placeholder — a comment-thread screen and
-- "reposted by" feed entries are the only pieces still missing, and both
-- are purely additive later: comments needs no schema change to gain a
-- thread UI, and surfacing reposts as feed entries is a change to
-- get_home_feed alone, not to posts/post_media/reposts.

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2200),
  status text not null default 'published' check (status in ('published', 'deleted')),
  seq bigint generated always as identity,
  created_at timestamptz not null default now()
);

comment on table public.comments is
  'Flat (no threading yet) comments on a post. Soft-deleted via status,
   same as posts. seq orders comments deterministically alongside
   created_at, same tiebreaker convention as posts.seq.';

create index comments_post_id_idx on public.comments (post_id, seq);

alter table public.comments enable row level security;

create policy "Users can read comments on visible posts"
on public.comments
for select
to authenticated
using (
  exists (
    select 1 from public.posts p
    where p.id = comments.post_id
      and (p.author_id = auth.uid() or (p.status = 'published' and public.post_is_visible_to(p.author_id)))
  )
);

create policy "Users can comment on visible posts"
on public.comments
for insert
to authenticated
with check (
  author_id = auth.uid()
  and exists (
    select 1 from public.posts p
    where p.id = comments.post_id and p.status = 'published' and public.post_is_visible_to(p.author_id)
  )
);

create policy "Users can soft-delete their own comments"
on public.comments
for update
to authenticated
using (author_id = auth.uid())
with check (author_id = auth.uid());

grant select, insert on public.comments to authenticated;
grant update (status) on public.comments to authenticated;

-- reposts ---------------------------------------------------------------

create table public.reposts (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  comment text check (char_length(comment) <= 2200),
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);

comment on table public.reposts is
  'One repost per (post, user) — a user can repost a given post at most
   once, optionally with a comment ("quote repost"). Not yet surfaced as
   feed entries; see this file''s header comment.';

create index reposts_user_id_idx on public.reposts (user_id);

alter table public.reposts enable row level security;

create policy "Users can read their own reposts"
on public.reposts
for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can repost visible posts"
on public.reposts
for insert
to authenticated
with check (
  auth.uid() = user_id
  and exists (
    select 1 from public.posts p
    where p.id = reposts.post_id and p.status = 'published' and public.post_is_visible_to(p.author_id)
  )
);

create policy "Users can remove their own reposts"
on public.reposts
for delete
to authenticated
using (auth.uid() = user_id);

grant select, insert, delete on public.reposts to authenticated;
