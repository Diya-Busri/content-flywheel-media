-- Zolop: Year 1.5 Phase F9.5 — delete_feed_item
--
-- The sole entry point for a user deleting a piece of content they
-- authored (post, progress update, recommendation, opportunity, help
-- request, offer, or poll — every kind feed_items currently supports).
-- Soft delete only: sets feed_items.status = 'deleted', and — the one
-- kind-specific step, since posts predates feed_items and still carries
-- its own duplicate status column — also sets posts.status = 'deleted'
-- when kind = 'post'. Every feed/search-reading RPC already filters
-- strictly on status = 'published' (get_home_feed, get_opportunity_feed,
-- search_feed_items, get_profile_feed), so this alone is sufficient for
-- the item to disappear from every surface with no RPC changes there.
--
-- Deliberately never a hard DELETE: reports.reported_feed_item_id and
-- reports.reported_comment_id are ON DELETE CASCADE from feed_items/
-- feed_item_comments — a real DELETE would silently destroy moderation
-- evidence exactly when it matters most (right after something got
-- reported and the author tries to cover their tracks). An UPDATE never
-- triggers that cascade, so reports, likes, bookmarks, and comments
-- referencing the item all survive untouched as historical data — this
-- is the entire reason status-based soft delete is the only acceptable
-- design here, not a stylistic choice.
--
-- SECURITY INVOKER, not DEFINER: unlike set_offer_status's own table
-- (which has zero UPDATE grant to authenticated, forcing DEFINER after
-- that was learned the hard way in 20260730170000), both feed_items and
-- posts already carry a working column-scoped grant that includes
-- `status` (20260719140000, 20260719130100) backing their own existing
-- "author can update their own row" RLS policies. Invoker is therefore
-- sufficient and is the more minimal-privilege choice — no elevation to
-- reach for when the underlying grant already covers exactly the one
-- column this function touches.
--
-- Idempotent by construction, not by a special-cased branch: the UPDATE
-- has no `status <> 'deleted'` guard, so calling this twice on the same
-- item just re-affirms status = 'deleted' both times and succeeds
-- silently either way. A call against an item the caller doesn't own, or
-- one that no longer exists, matches zero rows and is a silent no-op —
-- the same "no-op rather than raise" posture set_offer_status and
-- content_flywheel_sync already established, chosen there (and reused
-- here) specifically to avoid distinguishing "not found" from "not
-- yours" in a way that would let a caller enumerate other users' ids.

create or replace function public.delete_feed_item(p_feed_item_id uuid)
returns void
language plpgsql
security invoker
set search_path to 'public'
as $function$
declare
  v_kind text;
begin
  update public.feed_items
  set status = 'deleted'
  where id = p_feed_item_id and author_id = auth.uid()
  returning kind into v_kind;

  if v_kind is null then
    return;
  end if;

  if v_kind = 'post' then
    update public.posts
    set status = 'deleted'
    where id = p_feed_item_id and author_id = auth.uid();
  end if;
end;
$function$;

comment on function public.delete_feed_item is
  'F9.5 — soft-deletes a feed item the caller owns (any kind): sets
   feed_items.status = ''deleted'', plus posts.status = ''deleted'' when
   kind = ''post''. Idempotent (calling twice succeeds silently) and a
   silent no-op for a nonexistent item or one the caller does not own.
   Never a hard delete — reports, likes, bookmarks, and comments
   referencing the item are preserved untouched as historical/moderation
   data. SECURITY INVOKER: relies on feed_items'' and posts'' own
   existing column-scoped UPDATE grants and RLS policies, which already
   permit exactly this write for the row''s own author.';

revoke all on function public.delete_feed_item(uuid) from public, anon;
grant execute on function public.delete_feed_item(uuid) to authenticated;
