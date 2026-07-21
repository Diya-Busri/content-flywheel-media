-- Zolop: Phase 8 bug fix — the real root cause of create_report's
-- permission failure, superseding 20260721130000
--
-- 20260721130000 granted select (id) on reports to authenticated, which
-- was necessary but not sufficient — it only cleared the column-privilege
-- check for RETURNING and left the actual failure in place. Root cause,
-- confirmed empirically against the live project: Postgres enforces an
-- implicit SELECT-policy check whenever an INSERT uses RETURNING on a
-- table with row security enabled — this is separate from, and in
-- addition to, the INSERT policy's own WITH CHECK. reports has an INSERT
-- policy (reporter_id = auth.uid(), which every row create_report builds
-- already satisfies) but deliberately zero SELECT policy — "not even the
-- reporter who filed it" can read a report back, per create_reports.sql's
-- own header comment. With no SELECT policy to satisfy, Postgres refuses
-- to hand the freshly-inserted row back through RETURNING at all and
-- raises "new row violates row-level security policy", aborting the
-- whole statement — verified directly: the same insert with
-- `Prefer: return=minimal` (no RETURNING) succeeds every time;
-- requesting a representation back fails every time, with or without the
-- select(id) grant.
--
-- The only fix consistent with "zero client read path, including the
-- reporter" is to stop asking the database to return the row at all.
-- create_report now generates the id itself before inserting and passes
-- it in explicitly, rather than reading it back via RETURNING — the
-- function still returns the id to its caller (useful for e.g. optimistic
-- UI), it just never asks Postgres to prove that id by re-selecting the
-- row. This requires no SELECT policy and no SELECT grant, so the
-- previous migration's grant is revoked here as unnecessary: with it in
-- place but no matching policy, it was already inert (RLS's default-deny
-- still blocks every direct SELECT regardless of the column grant), but
-- keeping a no-longer-needed grant around would misleadingly suggest
-- reports has some sanctioned read path when it still has none.

revoke select (id) on public.reports from authenticated;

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
  v_id uuid := gen_random_uuid();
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
    insert into public.reports (id, reporter_id, kind, reported_user_id, reason, details)
    values (v_id, auth.uid(), 'user', p_target_id, p_reason, v_details);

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
    insert into public.reports (id, reporter_id, kind, reported_feed_item_id, reason, details)
    values (v_id, auth.uid(), 'feed_item', p_target_id, p_reason, v_details);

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
    insert into public.reports (id, reporter_id, kind, reported_comment_id, reason, details)
    values (v_id, auth.uid(), 'comment', p_target_id, p_reason, v_details);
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
   reporter or anyone else sees. Generates its own id and inserts it
   explicitly rather than using RETURNING — see this migration''s header
   for why RETURNING is incompatible with reports'' zero-SELECT-policy
   design.';
