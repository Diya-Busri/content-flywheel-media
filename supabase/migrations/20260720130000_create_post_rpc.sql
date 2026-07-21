-- Zolop: Phase 2 — create_post RPC
--
-- posts.posts_feed_item_fk (id, author_id) -> feed_items (id, author_id)
-- means a post row cannot be inserted at all unless a matching feed_items
-- row already exists first — the same structural requirement
-- create_progress_update/create_recommendation already solve for their
-- own kinds, applied here for the one content type that never got this
-- treatment despite predating both of them. Confirmed live before writing
-- this: select count(*) from posts returns 0 — no client has ever been
-- able to create one.
--
-- p_format is restricted here to 'text'/'photo' only — narrower than
-- posts.format's own check constraint ('video'/'carousel' also allowed
-- at the column level, for a later phase). This is a deliberate MVP
-- scope boundary per the approved Post-presentation architecture: a Post
-- is the content, attached media determines presentation, and this phase
-- only ships two presentations. Loosening this one check is all a future
-- carousel/video phase needs — no new migration for the table itself.

create or replace function public.create_post(
  p_caption text default null,
  p_format text default 'text',
  p_image_path text default null,
  p_image_width int default null,
  p_image_height int default null,
  p_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid := coalesce(p_id, gen_random_uuid());
begin
  if p_format not in ('text', 'photo') then
    raise exception 'Unsupported post format.';
  end if;

  if p_format = 'text' then
    if p_image_path is not null then
      raise exception 'A text post cannot have an image.';
    end if;
    if p_caption is null or char_length(trim(p_caption)) = 0 then
      raise exception 'A text post needs some text.';
    end if;
  end if;

  if p_format = 'photo' and p_image_path is null then
    raise exception 'A photo post needs an image.';
  end if;

  insert into public.feed_items (id, kind, author_id, visibility)
  values (v_id, 'post', auth.uid(), 'network');

  insert into public.posts (id, author_id, format, caption)
  values (v_id, auth.uid(), p_format, nullif(trim(coalesce(p_caption, '')), ''));

  if p_image_path is not null then
    insert into public.post_media (post_id, author_id, position, media_type, storage_path, width, height)
    values (v_id, auth.uid(), 0, 'image', p_image_path, p_image_width, p_image_height);
  end if;

  return v_id;
end;
$$;

comment on function public.create_post is
  'Atomically creates a post feed item: the feed_items envelope row
   (visibility always network, matching every existing post) and the
   posts detail row, plus one post_media row if an image was provided.
   security invoker — grants no privilege the caller did not already have
   for their own rows; RLS on every underlying table still applies exactly
   as if the client had inserted each row itself. p_format is restricted
   to text/photo for this phase — see this migration''s header comment.';

-- Standing default-privilege gotcha: revoke both PUBLIC and anon from the
-- moment of creation, not as a follow-up patch.
grant execute on function public.create_post(text, text, text, int, int, uuid) to authenticated;
revoke execute on function public.create_post(text, text, text, int, int, uuid) from anon;
revoke execute on function public.create_post(text, text, text, int, int, uuid) from public;
