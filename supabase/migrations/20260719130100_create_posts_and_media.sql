-- Zolop: Home Feed (Phase 1) — posts, post_media, and the shared
-- visibility helper both (and later likes/bookmarks/comments/reposts and
-- the storage policies) rely on.
--
-- author_id references auth.users, not public.profiles, matching every
-- other ownership column in the schema (user_goals.user_id,
-- consent_events.user_id, etc.) — profiles.id is only a PK that itself
-- references auth.users, so pointing here at profiles would be the only
-- FK in the schema doing so, for no benefit.
--
-- Counter columns (like_count, comment_count, bookmark_count,
-- repost_count, share_count) are maintained exclusively by triggers
-- defined in 20260719130400_create_post_counters_and_feed_rpc.sql — see
-- that migration's column-level GRANT for how clients are structurally
-- prevented from setting them directly, not just discouraged by policy.
--
-- Posts are soft-deleted (status = 'deleted'), never removed, consistent
-- with how user_goals is retired via status rather than DELETE.

-- post_is_visible_to --------------------------------------------------------
--
-- Row-level readability (can this user read this row at all, e.g. via a
-- direct profile link) is deliberately broader than home-feed membership
-- (self OR accepted-follow only, applied separately by get_home_feed in
-- the counters/RPC migration). This one function is the single source of
-- truth for the "readable at all" half, reused by posts, post_media,
-- likes, bookmarks, comments, reposts and the post-media storage policies
-- — defining it once here avoids the visibility rule drifting between
-- those call sites.
--
-- Reads profiles_public, not profiles: under security invoker (correct
-- here — no elevated privilege is needed, since profiles_public already
-- handles cross-user reads), a direct profiles query for another user's
-- row returns nothing, because that table's RLS is self-only.

create or replace function public.post_is_visible_to(p_author_id uuid)
returns boolean
language sql
stable
security invoker
as $$
  select
    auth.uid() = p_author_id
    or exists (
      select 1 from public.profiles_public pr
      where pr.id = p_author_id and pr.is_private = false
    )
    or exists (
      select 1 from public.follows f
      where f.follower_id = auth.uid() and f.followee_id = p_author_id and f.status = 'accepted'
    );
$$;

comment on function public.post_is_visible_to is
  'Row-level readability for a given author''s content — self, a public
   author, or an accepted follow. Broader than home-feed membership on
   purpose; see get_home_feed for the narrower followed-only filter.';

-- Explicit grant, matching every other client-facing function in this
-- schema (get_home_feed, increment_share_count, username_available) —
-- authenticated only, since this is an internal RLS/app helper, never
-- meant to be called directly by anon.
grant execute on function public.post_is_visible_to(uuid) to authenticated;

-- posts ---------------------------------------------------------------------

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users (id) on delete cascade,
  format text not null check (format in ('video', 'photo', 'carousel', 'text')),
  caption text check (char_length(caption) <= 2200),
  status text not null default 'published' check (status in ('published', 'deleted')),
  like_count integer not null default 0,
  comment_count integer not null default 0,
  bookmark_count integer not null default 0,
  repost_count integer not null default 0,
  share_count integer not null default 0,
  -- Tiebreaker for feed pagination ordering, same convention as
  -- user_intents.seq / consent_events.seq: two posts can share a
  -- created_at value at timestamptz precision, and seq is the only column
  -- guaranteed unique and monotonically ordered.
  seq bigint generated always as identity,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Target of post_media's composite foreign key below — makes it
  -- structurally impossible for a media row to reference a post owned by
  -- someone else, the same guarantee user_goals_id_user_id_key gives
  -- user_obstacles.
  constraint posts_id_author_id_key unique (id, author_id)
);

comment on table public.posts is
  'One row per post. format/caption/status are the only client-updatable
   columns — see the column-level GRANT below for how the counter columns
   are protected beyond RLS.';

create index posts_feed_cursor_idx on public.posts (created_at desc, seq desc);
create index posts_author_idx on public.posts (author_id, seq desc);

create trigger posts_set_updated_at
before update on public.posts
for each row
execute function public.set_updated_at();

alter table public.posts enable row level security;

create policy "Users can read visible posts"
on public.posts
for select
to authenticated
using (
  author_id = auth.uid()
  or (status = 'published' and public.post_is_visible_to(author_id))
);

create policy "Users can insert their own posts"
on public.posts
for insert
to authenticated
with check (author_id = auth.uid());

create policy "Users can update their own posts"
on public.posts
for update
to authenticated
using (author_id = auth.uid())
with check (author_id = auth.uid());

-- No delete policy: posts are retired via status = 'deleted', consistent
-- with user_goals/profiles avoiding self-serve row deletion.

-- Column-level grant intentionally excludes the counter columns — see
-- 20260719130400_create_post_counters_and_feed_rpc.sql, which grants
-- update on the counters separately to nobody but the security definer
-- trigger function that maintains them.
grant select, insert on public.posts to authenticated;
grant update (format, caption, status) on public.posts to authenticated;

-- post_media ------------------------------------------------------------
--
-- author_id is denormalized (also derivable via posts.author_id) so RLS
-- can check it directly without a join, the same pattern legal_consent_events
-- and user_obstacles already use. The composite foreign key against
-- posts (id, author_id) makes a mismatched author structurally impossible,
-- not just RLS-discouraged — identical reasoning to
-- user_obstacles_goal_owner_fk.

create table public.post_media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null,
  author_id uuid not null references auth.users (id) on delete cascade,
  position smallint not null default 0 check (position >= 0 and position < 10),
  media_type text not null check (media_type in ('image', 'video')),
  storage_path text not null,
  poster_path text,
  width integer,
  height integer,
  duration_ms integer,
  created_at timestamptz not null default now(),
  constraint post_media_post_author_fk
    foreign key (post_id, author_id) references public.posts (id, author_id) on delete cascade,
  constraint post_media_position_unique unique (post_id, position)
);

comment on table public.post_media is
  'Media items for a post — one row per image, or one row for a video.
   width/height are captured up front so the feed can reserve correct
   aspect-ratio space before media loads, avoiding layout shift.
   storage_path is a path within the post-media storage bucket (see
   20260719130500_create_post_media_storage_and_realtime.sql), never a
   public URL.';

create index post_media_post_id_idx on public.post_media (post_id);

alter table public.post_media enable row level security;

create policy "Users can read visible post media"
on public.post_media
for select
to authenticated
using (
  author_id = auth.uid()
  or exists (
    select 1 from public.posts p
    where p.id = post_media.post_id
      and p.status = 'published'
      and public.post_is_visible_to(p.author_id)
  )
);

create policy "Users can insert media on their own posts"
on public.post_media
for insert
to authenticated
with check (
  author_id = auth.uid()
  and exists (select 1 from public.posts p where p.id = post_media.post_id and p.author_id = auth.uid())
);

-- No update/delete policy: a post's media is fixed at creation. Editing a
-- post means changing its caption, or deleting the whole post (which
-- cascades to its media via post_media_post_author_fk's on delete cascade).

grant select, insert on public.post_media to authenticated;
