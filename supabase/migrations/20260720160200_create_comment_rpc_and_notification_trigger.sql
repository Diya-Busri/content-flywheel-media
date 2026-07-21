-- Zolop: Phase 5 — comment creation/retrieval RPCs + new_comment notification
--
-- create_feed_item_comment is the single creation entry point for every
-- comment on every kind (Post, Progress Update, Recommendation) — no
-- direct client insert path, unlike follows/likes/bookmarks. security
-- invoker: it performs exactly the insert a client could already legally
-- perform under feed_item_comments' existing RLS (author_id = auth.uid()
-- + feed_items_is_visible_to()), centralized so future comment behavior
-- (rate limiting, mentions, etc.) has one place to live rather than being
-- duplicated across every call site.
--
-- get_feed_item_comments returns newest-first, matching the rest of this
-- phase's ordering decision — cursor pagination continues newest-first
-- throughout (p_cursor_seq is the last row's seq; next page is
-- fic.seq < p_cursor_seq).

create or replace function public.create_feed_item_comment(
  p_feed_item_id uuid,
  p_body text
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
  v_body text := nullif(trim(coalesce(p_body, '')), '');
begin
  if v_body is null then
    raise exception 'A comment needs some text.';
  end if;

  if char_length(v_body) > 2200 then
    raise exception 'Comment is too long.';
  end if;

  insert into public.feed_item_comments (feed_item_id, author_id, body)
  values (p_feed_item_id, auth.uid(), v_body)
  returning id into v_id;

  return v_id;
end;
$$;

comment on function public.create_feed_item_comment is
  'Single creation entry point for comments on any feed_items kind.
   security invoker — the insert still runs under feed_item_comments'' own
   RLS (author_id = auth.uid(), target item must be visible to the
   caller); this function centralizes validation, not privilege.';

grant execute on function public.create_feed_item_comment(uuid, text) to authenticated;
revoke execute on function public.create_feed_item_comment(uuid, text) from anon;
revoke execute on function public.create_feed_item_comment(uuid, text) from public;

-- get_feed_item_comments ---------------------------------------------------

create or replace function public.get_feed_item_comments(
  p_feed_item_id uuid,
  p_cursor_seq bigint default null,
  p_limit int default 20
)
returns table (
  id uuid,
  feed_item_id uuid,
  author_id uuid,
  author_username text,
  author_display_name text,
  author_avatar_path text,
  body text,
  created_at timestamptz,
  seq bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    fic.id, fic.feed_item_id, fic.author_id,
    pr.username, pr.display_name, pr.avatar_path,
    fic.body, fic.created_at, fic.seq
  from public.feed_item_comments fic
  join public.profiles_public pr on pr.id = fic.author_id
  where fic.feed_item_id = p_feed_item_id
    and fic.status = 'published'
    and exists (
      select 1 from public.feed_items fi
      where fi.id = fic.feed_item_id
        and fi.status = 'published'
        and public.feed_items_is_visible_to(
          fi.author_id, fi.visibility, fi.status, fi.goal_category,
          fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language
        )
    )
    and (p_cursor_seq is null or fic.seq < p_cursor_seq)
  order by fic.seq desc
  limit p_limit;
$$;

comment on function public.get_feed_item_comments is
  'Newest-first comment list for one feed item, gated by the same
   feed_items_is_visible_to() predicate as every other feed query. Pass
   the last row''s seq as the next page''s cursor; omit for the first
   page.';

grant execute on function public.get_feed_item_comments(uuid, bigint, int) to authenticated;
revoke execute on function public.get_feed_item_comments(uuid, bigint, int) from anon;
revoke execute on function public.get_feed_item_comments(uuid, bigint, int) from public;

-- new_comment notification trigger -----------------------------------------
--
-- The piece Phase 3 explicitly deferred: "Add the comment trigger and any
-- necessary comment reference later as part of Phase 5, once the generic
-- comments implementation is finalised." feed_item_id was already reserved
-- nullable on notifications for exactly this. Skips self-comments (no
-- notification for commenting on your own item).

create or replace function public.notifications_on_new_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recipient uuid;
begin
  select author_id into v_recipient from public.feed_items where id = new.feed_item_id;

  if v_recipient is not null and v_recipient <> new.author_id then
    insert into public.notifications (recipient_id, actor_id, kind, feed_item_id)
    values (v_recipient, new.author_id, 'new_comment', new.feed_item_id);
  end if;

  return new;
end;
$$;

comment on function public.notifications_on_new_comment is
  'Creates one new_comment notification per feed_item_comments insert,
   for the parent item''s author — skipped when the commenter is the
   author. security definer for the same reason notifications_on_new_follow
   already is: the caller has no insert grant on notifications at all.';

revoke execute on function public.notifications_on_new_comment() from anon, authenticated;

create trigger feed_item_comments_notify_new_comment
after insert on public.feed_item_comments
for each row execute function public.notifications_on_new_comment();
