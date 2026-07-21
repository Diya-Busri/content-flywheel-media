-- Zolop: Phase 8 — wire is_blocked_pair into every existing visibility/
-- interaction/notification choke point, for complete mutual invisibility.
--
-- Deliberately the smallest possible change to each function: one
-- `and not public.is_blocked_pair(...)` condition, no restructuring. This
-- is the highest-blast-radius migration in this phase — post_is_visible_to
-- and feed_items_is_visible_to are the single gates nearly every existing
-- read/write in the schema already runs through (posts/media/likes/
-- bookmarks/legacy-comments/reposts/storage via the first;
-- progress_updates/recommendations/opportunities/help_requests/comments/
-- feed_item_bookmarks via the second) — patching these two functions
-- alone covers almost everything without touching a single call site.
--
-- Three more targeted patches cover what those two don't reach:
-- search_users (queries profiles_public directly, not through either
-- visibility function), follows' insert check (prevents new follow
-- requests between a blocked pair), and notifications (hides historical
-- rows from a now-blocked actor, a backstop since new ones can no longer
-- be generated once the underlying follow/comment is itself prevented).
--
-- get_profile_by_username is new: the one lookup that answers "does this
-- profile open at all", not just "is its content visible" — see its own
-- comment for why profiles_public itself is deliberately left untouched.

-- post_is_visible_to ---------------------------------------------------------

create or replace function public.post_is_visible_to(p_author_id uuid)
returns boolean
language sql
stable
security invoker
as $$
  select
    not public.is_blocked_pair(auth.uid(), p_author_id)
    and (
      auth.uid() = p_author_id
      or exists (
        select 1 from public.profiles_public pr
        where pr.id = p_author_id and pr.is_private = false
      )
      or exists (
        select 1 from public.follows f
        where f.follower_id = auth.uid() and f.followee_id = p_author_id and f.status = 'accepted'
      )
    );
$$;

comment on function public.post_is_visible_to is
  'Row-level readability for a given author''s content — self, a public
   author, or an accepted follow, unless either party has blocked the
   other, which now overrides every other condition. Broader than
   home-feed membership on purpose; see get_home_feed for the narrower
   followed-only filter.';

-- feed_items_is_visible_to ---------------------------------------------------

create or replace function public.feed_items_is_visible_to(
  p_author_id uuid,
  p_visibility text,
  p_status text,
  p_goal_category text,
  p_obstacle_tag_slugs text[],
  p_intent_slugs text[],
  p_skill_tags text[],
  p_location_slug text,
  p_language text
)
returns boolean
language sql
stable
security invoker
as $$
  select
    not public.is_blocked_pair(auth.uid(), p_author_id)
    and (
      auth.uid() = p_author_id
      or exists (
        select 1 from public.follows f
        where f.follower_id = auth.uid() and f.followee_id = p_author_id and f.status = 'accepted'
      )
      or (
        p_visibility = 'discoverable'
        and p_status = 'published'
        and exists (
          select 1 from public.profiles_public pr
          where pr.id = p_author_id
            and pr.is_private = false
            and pr.created_at < now() - interval '24 hours'
        )
        and (
          (
            p_goal_category is not null
            and exists (
              select 1 from public.user_goals ug
              where ug.user_id = auth.uid()
                and ug.status = 'active'
                and ug.goal_type_slug is not null
                and public.goal_type_category(ug.goal_type_slug) = p_goal_category
            )
          )
          or (
            p_obstacle_tag_slugs is not null
            and exists (
              select 1 from public.user_obstacles uo
              where uo.user_id = auth.uid()
                and uo.status = 'open'
                and uo.tag_slug = any(p_obstacle_tag_slugs)
            )
          )
          or (
            p_intent_slugs is not null
            and exists (
              select 1 from public.user_intents ui
              where ui.user_id = auth.uid()
                and ui.intent_slug = any(p_intent_slugs)
                and ui.seq = (select max(seq) from public.user_intents where user_id = auth.uid())
            )
          )
          or (
            p_skill_tags is not null
            and exists (
              select 1 from public.user_memory um
              where um.user_id = auth.uid() and um.category = 'skill' and um.key = any(p_skill_tags)
            )
          )
          or (
            p_location_slug is not null
            and exists (
              select 1 from public.user_memory um
              where um.user_id = auth.uid() and um.category = 'location_preference' and um.value = p_location_slug
            )
          )
          or (
            p_language is not null
            and exists (
              select 1 from public.user_memory um
              where um.user_id = auth.uid() and um.category = 'language' and um.value = p_language
            )
          )
        )
      )
    );
$$;

comment on function public.feed_items_is_visible_to is
  'Row-level readability for a feed_items row, given its own column
   values. Self and accepted-follow always pass, a discoverable/published/
   relevance-matched item from a public non-brand-new account also passes
   — unless either party has blocked the other, which now overrides every
   other condition (checked first, short-circuiting the rest). See
   get_opportunity_feed for how these same tags drive ranking, not just
   visibility.';

-- search_users ----------------------------------------------------------

create or replace function public.search_users(p_query text, p_limit int default 20)
returns setof public.profiles_public
language sql
stable
security invoker
set search_path = public
as $$
  select *
  from public.profiles_public
  where p_query is not null
    and char_length(trim(p_query)) > 0
    and (username ilike '%' || p_query || '%' or display_name ilike '%' || p_query || '%')
    and not public.is_blocked_pair(auth.uid(), id)
  order by username asc
  limit p_limit;
$$;

comment on function public.search_users is
  'Simple ILIKE match on username/display_name over profiles_public,
   excluding either direction of a block. Private accounts are still
   included by design — see this function''s original migration''s header
   comment. No ranking beyond username order.';

-- follows: block new follow requests between a blocked pair -----------------

alter policy "Users can create their own follow requests"
on public.follows
with check (auth.uid() = follower_id and not public.is_blocked_pair(follower_id, followee_id));

-- get_notifications / get_unread_notification_count --------------------------

create or replace function public.get_notifications(
  p_cursor_seq bigint default null,
  p_limit int default 20
)
returns table (
  id uuid,
  kind text,
  actor_id uuid,
  actor_username text,
  actor_display_name text,
  actor_avatar_path text,
  feed_item_id uuid,
  body text,
  read_at timestamptz,
  created_at timestamptz,
  seq bigint
)
language sql
stable
security invoker
as $$
  select
    n.id, n.kind, n.actor_id,
    pr.username, pr.display_name, pr.avatar_path,
    n.feed_item_id, n.body, n.read_at, n.created_at, n.seq
  from public.notifications n
  left join public.profiles_public pr on pr.id = n.actor_id
  where n.recipient_id = auth.uid()
    and (n.actor_id is null or not public.is_blocked_pair(auth.uid(), n.actor_id))
    and (p_cursor_seq is null or n.seq < p_cursor_seq)
  order by n.seq desc
  limit p_limit;
$$;

comment on function public.get_notifications is
  'Paginated notification list for the caller only (recipient_id =
   auth.uid(), enforced here and redundantly by RLS), excluding rows whose
   actor is now blocked in either direction. Pass the last row''s seq as
   the next page''s cursor; omit for the first page.';

create or replace function public.get_unread_notification_count()
returns int
language sql
stable
security invoker
as $$
  select count(*)::int
  from public.notifications
  where recipient_id = auth.uid()
    and read_at is null
    and (actor_id is null or not public.is_blocked_pair(auth.uid(), actor_id));
$$;

comment on function public.get_unread_notification_count is
  'Count of the caller''s own unread notifications, excluding a now-
   blocked actor''s rows, for the Alerts tab badge.';

-- get_profile_by_username ----------------------------------------------------
--
-- profiles_public itself is deliberately left untouched: it's joined by
-- name in a dozen existing feed/search RPCs purely to resolve author
-- display fields for rows already excluded upstream by
-- post_is_visible_to/feed_items_is_visible_to when a block applies, so
-- filtering it directly would be redundant there and would risk quietly
-- changing behaviour at every one of those call sites for no benefit.
-- Opening a specific profile by username is different: it's the one place
-- "does this profile exist at all" is asked directly, so it gets its own
-- block-aware function instead, replacing use-profile.ts's previous direct
-- profiles_public query. A blocked-either-direction lookup returns no row
-- at all — indistinguishable from a genuinely nonexistent username, which
-- is the point: no client-visible signal ever confirms a block caused it.

create or replace function public.get_profile_by_username(p_username text)
returns table (
  id uuid,
  username text,
  display_name text,
  bio text,
  avatar_path text,
  is_private boolean,
  created_at timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  select pr.id, pr.username, pr.display_name, pr.bio, pr.avatar_path, pr.is_private, pr.created_at
  from public.profiles_public pr
  where lower(pr.username) = lower(p_username)
    and not public.is_blocked_pair(auth.uid(), pr.id);
$$;

comment on function public.get_profile_by_username is
  'Profile lookup by username for the public profile screen. Returns no
   row at all if either party has blocked the other — the profile is
   treated as nonexistent, never surfaced with a distinct "blocked" state,
   by explicit design. authenticated-only: the profile screen this backs
   is itself only reachable once fully signed in (see _layout.tsx''s
   Stack.Protected guards), so there is no anon use case to support here,
   unlike post_is_visible_to.';

grant execute on function public.get_profile_by_username(text) to authenticated;
revoke execute on function public.get_profile_by_username(text) from anon;
revoke execute on function public.get_profile_by_username(text) from public;
