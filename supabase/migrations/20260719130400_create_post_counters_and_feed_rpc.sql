-- Zolop: Home Feed (Phase 1) — counter maintenance, get_home_feed, and
-- increment_share_count
--
-- Counter-column protection is defense in depth beyond RLS: posts' column
-- GRANT (see 20260719130100_create_posts_and_media.sql) already excludes
-- like_count/comment_count/bookmark_count/repost_count/share_count from
-- what a client can UPDATE directly — even a buggy or malicious client
-- attempting posts.update({like_count: 999999}) is rejected at the grant
-- level, before RLS is ever evaluated. The only way these columns change
-- is via the triggers below, which run as security definer (a genuine
-- cross-row need — bumping a row the caller doesn't hold the counter
-- column grant on — the same class of justification username_available
-- already uses).

create or replace function public.bump_post_counter()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_column text := TG_ARGV[0];
  v_delta integer := 0;
  v_post_id uuid;
begin
  if TG_OP = 'INSERT' then
    v_delta := 1;
    v_post_id := new.post_id;
  elsif TG_OP = 'DELETE' then
    v_delta := -1;
    v_post_id := old.post_id;
  elsif TG_OP = 'UPDATE' then
    -- Only comments' soft-delete transition reaches here (a published
    -- comment moving to deleted) — any other update is a no-op for the
    -- counter.
    if old.status = 'published' and new.status = 'deleted' then
      v_delta := -1;
      v_post_id := new.post_id;
    else
      return new;
    end if;
  end if;

  execute format('update public.posts set %I = greatest(0, %I + $1) where id = $2', v_column, v_column)
  using v_delta, v_post_id;

  if TG_OP = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

comment on function public.bump_post_counter is
  'Shared counter-maintenance trigger, parameterized via TG_ARGV(0) with
   the target column name — reused across likes/bookmarks/reposts (insert
   and delete) and comments (insert, and the published->deleted soft-delete
   transition). security definer because the caller''s own column grant on
   posts deliberately excludes the counter columns; this function is the
   only path that can change them.';

create trigger likes_bump_like_count
after insert or delete on public.likes
for each row execute function public.bump_post_counter('like_count');

create trigger bookmarks_bump_bookmark_count
after insert or delete on public.bookmarks
for each row execute function public.bump_post_counter('bookmark_count');

create trigger reposts_bump_repost_count
after insert or delete on public.reposts
for each row execute function public.bump_post_counter('repost_count');

create trigger comments_bump_comment_count_insert
after insert on public.comments
for each row execute function public.bump_post_counter('comment_count');

create trigger comments_bump_comment_count_delete
after update on public.comments
for each row execute function public.bump_post_counter('comment_count');

-- get_home_feed ---------------------------------------------------------
--
-- The single load-bearing decision for future ranking: the client only
-- ever calls this function, never queries posts directly for feed
-- purposes. All future ranking/recommendation logic lives inside this
-- function body — swapping reverse-chronological for a scored/weighted
-- feed later is a change here alone, zero client or schema rework.
--
-- security invoker (not definer): RLS on posts/likes/bookmarks/follows
-- still gates every row read here, the same posture as set_focus_goal.
-- Every table this reads is either self-scoped (likes/bookmarks/follows
-- via auth.uid()) or explicitly public-readable (profiles_public), so no
-- elevated privilege is needed.
--
-- Cursor pagination on (created_at, seq), the same tiebreaker convention
-- already used for user_intents/consent_events: two posts can share a
-- created_at value at timestamptz precision, so seq is what actually
-- guarantees a stable, gap-free page boundary.

create or replace function public.get_home_feed(
  p_cursor_created_at timestamptz default null,
  p_cursor_seq bigint default null,
  p_limit int default 20
)
returns table (
  id uuid,
  author_id uuid,
  format text,
  caption text,
  status text,
  like_count integer,
  comment_count integer,
  bookmark_count integer,
  repost_count integer,
  share_count integer,
  seq bigint,
  created_at timestamptz,
  updated_at timestamptz,
  author_username text,
  author_display_name text,
  author_avatar_path text,
  author_is_private boolean,
  liked boolean,
  bookmarked boolean,
  media jsonb
)
language sql
stable
security invoker
as $$
  select
    p.id, p.author_id, p.format, p.caption, p.status,
    p.like_count, p.comment_count, p.bookmark_count, p.repost_count, p.share_count,
    p.seq, p.created_at, p.updated_at,
    pr.username, pr.display_name, pr.avatar_path, pr.is_private,
    (l.user_id is not null) as liked,
    (b.user_id is not null) as bookmarked,
    -- Aggregated here rather than joined row-per-media-item, since a post
    -- returns as exactly one feed row regardless of carousel length.
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', pm.id,
            'position', pm.position,
            'media_type', pm.media_type,
            'storage_path', pm.storage_path,
            'poster_path', pm.poster_path,
            'width', pm.width,
            'height', pm.height,
            'duration_ms', pm.duration_ms
          )
          order by pm.position
        )
        from public.post_media pm
        where pm.post_id = p.id
      ),
      '[]'::jsonb
    ) as media
  from public.posts p
  join public.profiles_public pr on pr.id = p.author_id
  left join public.likes l on l.post_id = p.id and l.user_id = auth.uid()
  left join public.bookmarks b on b.post_id = p.id and b.user_id = auth.uid()
  where p.status = 'published'
    -- Home-feed membership is a strict subset of post_is_visible_to's
    -- row-level readability: self OR accepted-follow ONLY. A public
    -- stranger's post is readable if linked directly (post_is_visible_to
    -- would allow it) but must never appear in the home feed itself —
    -- hence this narrower check instead of reusing post_is_visible_to
    -- here.
    and (
      p.author_id = auth.uid()
      or exists (
        select 1 from public.follows f
        where f.follower_id = auth.uid() and f.followee_id = p.author_id and f.status = 'accepted'
      )
    )
    and (
      p_cursor_created_at is null
      or (p.created_at, p.seq) < (p_cursor_created_at, p_cursor_seq)
    )
  order by p.created_at desc, p.seq desc
  limit p_limit;
$$;

comment on function public.get_home_feed is
  'Paginated home feed: self + accepted-follow posts only, newest first,
   joined with the author''s public profile fields and the caller''s own
   liked/bookmarked state. Pass the last row''s created_at/seq as the next
   page''s cursor; omit both for the first page.';

grant execute on function public.get_home_feed(timestamptz, bigint, int) to authenticated;

-- increment_share_count ---------------------------------------------------
--
-- Fired when the OS share sheet (React Native's built-in Share.share(),
-- no new dependency) is invoked — counts share-intent, not confirmed
-- delivery, since the share sheet doesn't reliably report completion.
-- security definer for the same reason as bump_post_counter (the caller
-- has no column grant to update share_count directly); still checks
-- post_is_visible_to itself, so a client can't use this as a side channel
-- to confirm a private post's existence or inflate a post it can't see.

create or replace function public.increment_share_count(p_post_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.posts
  set share_count = share_count + 1
  where id = p_post_id
    and status = 'published'
    and public.post_is_visible_to(author_id);
end;
$$;

comment on function public.increment_share_count is
  'Best-effort share-intent counter, bumped when the caller invokes the OS
   share sheet for a post they can see. No-ops silently if the post is not
   visible to the caller or does not exist.';

grant execute on function public.increment_share_count(uuid) to authenticated;
