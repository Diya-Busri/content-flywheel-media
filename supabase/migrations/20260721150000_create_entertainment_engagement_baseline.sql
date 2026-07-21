-- Zolop: Phase 9, Task 9.2 — entertainment-engagement baseline
--
-- The denominator/comparison half of Phase 9's north-star proxy: weekly
-- like/comment counts the caller gave to post-kind content, mirroring
-- progress_events' per-actor shape (Task 9.1) so Task 9.3 can join the
-- two series by (user, week) directly. No new table and no new writes —
-- both signals already exist in likes and feed_item_comments; this is a
-- read-only aggregation over data already being collected.
--
-- security invoker, not definer: this reuses the SELECT access the
-- caller already has on both tables rather than granting anything new
-- (matches this schema's general preference for invoker wherever the
-- caller's own existing grants are sufficient — see create_report's own
-- comment on the same distinction). That has one real consequence worth
-- being explicit about: likes' SELECT policy is "auth.uid() = user_id"
-- (a like the caller gave stays visible to them permanently), but
-- feed_item_comments' SELECT policy is "the parent feed item is
-- currently visible" (see create_feed_item_engagement.sql), not
-- authorship. A comment the caller made on content that later becomes
-- invisible to them — deleted, unpublished, or a block applied
-- afterward — silently drops out of comment_count from that point on,
-- even though the action genuinely happened. Likes have no equivalent
-- gap. Acceptable for a proxy/baseline metric (Strategy V2 explicitly
-- scoped full attribution accuracy to a later "Nice to Have", not this
-- phase), but a real asymmetry between the two halves of this function's
-- output, not an oversight to silently ship.
--
-- 'post' kind only, matching Task 9.1's progress_update-only scope on
-- the other side of the comparison, and Phase 9's own feed-scope-cut
-- decision (Task 9.9) to isolate exactly the two kinds the hypothesis is
-- about. likes needs no kind filter at all — likes.post_id references
-- posts(id) directly, and only post-kind feed_items ever have a posts
-- row, so every like is structurally already post-only.

create or replace function public.get_weekly_entertainment_engagement()
returns table (
  week_start date,
  like_count bigint,
  comment_count bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    combined.week_start,
    sum(combined.like_count) as like_count,
    sum(combined.comment_count) as comment_count
  from (
    select
      date_trunc('week', l.created_at)::date as week_start,
      count(*) as like_count,
      0::bigint as comment_count
    from public.likes l
    where l.user_id = auth.uid()
    group by 1

    union all

    select
      date_trunc('week', fic.created_at)::date as week_start,
      0::bigint as like_count,
      count(*) as comment_count
    from public.feed_item_comments fic
    join public.feed_items fi on fi.id = fic.feed_item_id
    where fic.author_id = auth.uid()
      and fic.status = 'published'
      and fi.kind = 'post'
    group by 1
  ) combined
  group by combined.week_start
  order by combined.week_start;
$$;

comment on function public.get_weekly_entertainment_engagement is
  'Caller''s own weekly like + comment counts on post-kind content only —
   the entertainment-engagement half of Phase 9''s north-star proxy,
   directly comparable to progress_events (Task 9.1) by (user, week).
   Read-only; no new table, no new writes. See this migration''s header
   for a known accuracy asymmetry: like counts are permanent, comment
   counts can silently drop if the commented-on item later becomes
   invisible to the caller.';

grant execute on function public.get_weekly_entertainment_engagement() to authenticated;
revoke execute on function public.get_weekly_entertainment_engagement() from anon;
revoke execute on function public.get_weekly_entertainment_engagement() from public;
