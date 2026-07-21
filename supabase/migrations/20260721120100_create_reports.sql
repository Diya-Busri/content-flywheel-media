-- Zolop: Phase 8 — reporting
--
-- Deliberately independent of blocks/visibility: submitting a report only
-- ever creates a report row. It never hides, filters, or otherwise changes
-- what the reporter (or anyone else) sees — blocking remains the only
-- mechanism that does that, kept as a fully separate action. No reporter-
-- only hiding is implemented here, by explicit instruction.
--
-- Reports are stored for future manual review only — no admin surface
-- exists in this app, so review happens via direct database access by
-- whoever operates the project. Accordingly there is no client SELECT
-- policy at all: a report is readable by nobody through the app, not even
-- the reporter who filed it. This mirrors notifications' own "zero client
-- insert path" posture, inverted — here it's zero client *read* path.
--
-- One shared table for all three report kinds (user/feed_item/comment),
-- not three separate tables — three nullable, individually-FK'd target
-- columns with a CHECK tying exactly one non-null column to `kind`,
-- preferred over a single untyped polymorphic target_id to keep real
-- referential integrity, matching this schema's consistent style.

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('user', 'feed_item', 'comment')),
  reported_user_id uuid references auth.users (id) on delete cascade,
  reported_feed_item_id uuid references public.feed_items (id) on delete cascade,
  reported_comment_id uuid references public.feed_item_comments (id) on delete cascade,
  reason text not null check (
    reason in ('spam', 'harassment', 'hate_speech', 'sexual_content', 'violence', 'misinformation', 'other')
  ),
  details text check (char_length(details) <= 1000),
  created_at timestamptz not null default now(),
  constraint reports_target_matches_kind check (
    (kind = 'user' and reported_user_id is not null and reported_feed_item_id is null and reported_comment_id is null)
    or (kind = 'feed_item' and reported_feed_item_id is not null and reported_user_id is null and reported_comment_id is null)
    or (kind = 'comment' and reported_comment_id is not null and reported_user_id is null and reported_feed_item_id is null)
  )
);

comment on table public.reports is
  'One row per report, for future manual review only — no client SELECT
   policy exists, so no client (including the reporter) can ever read
   reports back through the app. reported_feed_item_id covers all five
   feed_items kinds uniformly (they all share that envelope''s id). Never
   changes what anyone sees — see this migration''s header comment.';

-- Partial unique indexes, one per kind: prevents a reporter from
-- submitting the same target twice. A single multi-column UNIQUE
-- constraint across all three nullable target columns would not actually
-- enforce this — standard SQL NULL semantics mean two rows are never
-- considered duplicates if any compared column is NULL on either side,
-- which every row here has for two of the three target columns.
create unique index reports_unique_user on public.reports (reporter_id, reported_user_id) where kind = 'user';
create unique index reports_unique_feed_item on public.reports (reporter_id, reported_feed_item_id) where kind = 'feed_item';
create unique index reports_unique_comment on public.reports (reporter_id, reported_comment_id) where kind = 'comment';

alter table public.reports enable row level security;

create policy "Reporters can file their own reports"
on public.reports
for insert
to authenticated
with check (reporter_id = auth.uid());

-- No select/update/delete policy for any client role: reports are
-- write-only from the app's perspective, by design — see this migration's
-- header comment.

grant insert on public.reports to authenticated;
revoke insert on public.reports from anon, public;
revoke select, update, delete on public.reports from authenticated, anon, public;

-- create_report -------------------------------------------------------------
--
-- Thin validation wrapper, the same validate-then-insert shape as
-- create_feed_listing: confirms the reported target actually exists and
-- was visible to the reporter (can't report something you can't see),
-- translates the partial-unique-index violation into a friendly message
-- instead of a raw constraint error. security invoker — performs exactly
-- the insert the caller could already do under reports' own RLS.

create or replace function public.create_report(
  p_kind text,
  p_reason text,
  p_target_id uuid,
  p_details text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
  v_details text := nullif(trim(coalesce(p_details, '')), '');
begin
  if p_kind not in ('user', 'feed_item', 'comment') then
    raise exception 'Unknown report kind.';
  end if;

  if p_reason not in ('spam', 'harassment', 'hate_speech', 'sexual_content', 'violence', 'misinformation', 'other') then
    raise exception 'Unknown report reason.';
  end if;

  if v_details is not null and char_length(v_details) > 1000 then
    raise exception 'Details are too long.';
  end if;

  if p_kind = 'user' then
    if not exists (select 1 from public.profiles_public where id = p_target_id) then
      raise exception 'This account could not be found.';
    end if;
    insert into public.reports (reporter_id, kind, reported_user_id, reason, details)
    values (auth.uid(), 'user', p_target_id, p_reason, v_details)
    returning id into v_id;

  elsif p_kind = 'feed_item' then
    if not exists (
      select 1 from public.feed_items fi
      where fi.id = p_target_id
        and fi.status = 'published'
        and public.feed_items_is_visible_to(
          fi.author_id, fi.visibility, fi.status, fi.goal_category,
          fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language
        )
    ) then
      raise exception 'This item is not available to report.';
    end if;
    insert into public.reports (reporter_id, kind, reported_feed_item_id, reason, details)
    values (auth.uid(), 'feed_item', p_target_id, p_reason, v_details)
    returning id into v_id;

  else
    if not exists (
      select 1 from public.feed_item_comments fic
      join public.feed_items fi on fi.id = fic.feed_item_id
      where fic.id = p_target_id
        and fic.status = 'published'
        and fi.status = 'published'
        and public.feed_items_is_visible_to(
          fi.author_id, fi.visibility, fi.status, fi.goal_category,
          fi.obstacle_tag_slugs, fi.intent_slugs, fi.skill_tags, fi.location_slug, fi.language
        )
    ) then
      raise exception 'This comment is not available to report.';
    end if;
    insert into public.reports (reporter_id, kind, reported_comment_id, reason, details)
    values (auth.uid(), 'comment', p_target_id, p_reason, v_details)
    returning id into v_id;
  end if;

  return v_id;
exception
  when unique_violation then
    raise exception 'You''ve already reported this.';
end;
$$;

comment on function public.create_report is
  'Single creation entry point for all three report kinds. Validates kind/
   reason against the fixed lists, confirms the target exists and (for
   feed_item/comment) is visible to the reporter, translates a duplicate-
   report attempt into a friendly message. Never changes what the
   reporter or anyone else sees.';

grant execute on function public.create_report(text, text, uuid, text) to authenticated;
revoke execute on function public.create_report(text, text, uuid, text) from anon;
revoke execute on function public.create_report(text, text, uuid, text) from public;
