-- Zolop: Phase 13, Task 13.2 — search_communities
--
-- A separate RPC from search_feed_items, not a new arm folded into it —
-- communities have no feed_items row at all (Task 9.1's own design), so
-- they cannot join into that function's existing feed_items-rooted union
-- without restructuring its core assumption. This mirrors how search
-- already works today: search_users and search_feed_items are two
-- independent, parallel-callable RPCs (use-search.ts's own existing
-- Promise.all), not one merged endpoint — this is a third of the same
-- shape, not a new pattern.
--
-- (search_feed_items already has a live poll arm — 'ideas' in Task 13.2's
-- own framing — confirmed by reading its current definition before
-- writing this migration; no change to search_feed_items was needed or
-- made for this task.)
--
-- Fields: id, name, slug, description — straight from communities' own
-- columns. member_count is computed (count of community_members rows),
-- matching this schema's existing precedent of exposing counts publicly
-- (post like_count/comment_count already work this way). is_member is
-- computed against auth.uid() so the client can render Join vs.
-- already-a-member without a second round trip, the same reason
-- get_profile_by_username returns viewer-relative computed fields.
--
-- No privacy/discoverability filter beyond p_query matching, because
-- communities have no such concept today (unlike feed_items' visibility
-- column) — every community is searchable by name/description once it
-- exists. Matches search_users'/search_feed_items' own SQL/STABLE/
-- search_path posture exactly.

create or replace function public.search_communities(p_query text, p_limit integer default 20)
returns table (
  id uuid,
  name text,
  slug text,
  description text,
  member_count bigint,
  is_member boolean
)
language sql
stable
set search_path to 'public'
as $function$
  select
    c.id,
    c.name,
    c.slug,
    c.description,
    (select count(*) from public.community_members cm where cm.community_id = c.id) as member_count,
    exists (
      select 1 from public.community_members cm
      where cm.community_id = c.id and cm.user_id = auth.uid()
    ) as is_member
  from public.communities c
  where p_query is not null
    and char_length(trim(p_query)) > 0
    and (c.name ilike '%' || p_query || '%' or c.description ilike '%' || p_query || '%')
  order by member_count desc, c.created_at desc, c.id asc
  limit p_limit;
$function$;

comment on function public.search_communities is
  'Task 13.2 — searches communities by name/description. member_count is
   computed publicly (matching existing count-exposure precedent);
   is_member is computed against auth.uid() for the calling client only.
   Deliberately separate from search_feed_items — communities have no
   feed_items row to join through. No privacy filter: communities have no
   discoverability concept today.';

revoke all on function public.search_communities(text, integer) from public, anon;
grant execute on function public.search_communities(text, integer) to authenticated;
