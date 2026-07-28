-- Zolop: comment editing — the author-only entry point for updating a
-- feed_item_comment's body.
--
-- body is intentionally NOT directly client-updatable: 20260721170100
-- revoked the table-level UPDATE grant precisely so a comment's text can
-- only change through validated server code, never a raw PostgREST PATCH
-- that would bypass create_feed_item_comment's checks. So, exactly like
-- acknowledge_comment does for acknowledged_at, this is a security definer
-- function that re-checks ownership itself — the caller has no direct
-- UPDATE grant on body at all.
--
-- Validation mirrors create_feed_item_comment (trim -> non-empty, length
-- <= 2200) and raises the same friendly messages. It returns the saved,
-- server-trimmed body so the client applies the canonical value rather than
-- assuming its own input. It deliberately does NOT touch notifications: an
-- edit is not a new comment, so create_feed_item_comment's notification
-- trigger is neither invoked nor duplicated here.

create or replace function public.update_feed_item_comment(
  p_comment_id uuid,
  p_body text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_body text := nullif(trim(coalesce(p_body, '')), '');
  v_updated text;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated.';
  end if;

  if v_body is null then
    raise exception 'A comment needs some text.';
  end if;

  if char_length(v_body) > 2200 then
    raise exception 'Comment is too long.';
  end if;

  update public.feed_item_comments
     set body = v_body
   where id = p_comment_id
     and author_id = auth.uid()
     and status = 'published'
  returning body into v_updated;

  -- No published comment owned by the caller matched: not theirs, doesn't
  -- exist, or already soft-deleted. Same author-only posture as
  -- acknowledge_comment's own ownership failure.
  if v_updated is null then
    raise exception 'You can only edit your own comment.';
  end if;

  return v_updated;
end;
$$;

comment on function public.update_feed_item_comment(uuid, text) is
  'Author-only edit of a feed_item_comment''s body. security definer for the
   same reason acknowledge_comment is: body has no client-facing UPDATE grant
   (revoked in 20260721170100 to prevent a raw PostgREST PATCH bypass), so the
   update runs here under an explicit author_id = auth.uid() check. Validates
   like create_feed_item_comment (non-empty, <= 2200) and returns the saved,
   server-trimmed body. Does not notify — an edit is not a new comment.';

grant execute on function public.update_feed_item_comment(uuid, text) to authenticated;
revoke execute on function public.update_feed_item_comment(uuid, text) from anon;
revoke execute on function public.update_feed_item_comment(uuid, text) from public;
