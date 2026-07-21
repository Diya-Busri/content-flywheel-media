-- Zolop: Phase 6 — create_feed_listing RPC
--
-- Single creation entry point for BOTH Opportunity and Help Request —
-- branches internally on p_kind to insert into the correct detail table
-- (opportunities or help_requests), per the explicit architecture
-- requirement: one creation RPC implementation, internally branching only
-- where necessary, not two parallel RPCs. Mirrors create_recommendation's
-- atomicity/validation posture otherwise: security invoker, feed_items
-- insert + one detail-table insert in the same statement.
--
-- Unlike create_recommendation (visibility hardcoded to 'discoverable'),
-- p_visibility is caller-supplied here and validated against
-- feed_items.visibility's own two values — Opportunity/Help Request are
-- the first kinds where the author genuinely chooses network vs.
-- discoverable at creation time, per feed_items' original design comment
-- (20260719140000).

create or replace function public.create_feed_listing(
  p_kind text,
  p_title text,
  p_description text,
  p_link_url text default null,
  p_goal_category text default null,
  p_visibility text default 'network',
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
  if p_kind not in ('opportunity', 'help_request') then
    raise exception 'Unknown listing kind.';
  end if;

  if p_title is null or char_length(trim(p_title)) = 0 then
    raise exception 'This needs a title.';
  end if;

  if p_description is null or char_length(trim(p_description)) = 0 then
    raise exception 'This needs a description.';
  end if;

  if p_goal_category is not null
    and p_goal_category not in (
      'hobby', 'content', 'freelance', 'business', 'career', 'skill', 'wellbeing', 'relationship'
    )
  then
    raise exception 'Unknown goal category.';
  end if;

  if p_link_url is not null and p_link_url !~* '^https?://' then
    raise exception 'Link must be a valid http(s) URL.';
  end if;

  if p_visibility not in ('network', 'discoverable') then
    raise exception 'Unknown visibility.';
  end if;

  insert into public.feed_items (id, kind, author_id, visibility, goal_category)
  values (v_id, p_kind, auth.uid(), p_visibility, p_goal_category);

  if p_kind = 'opportunity' then
    insert into public.opportunities (id, author_id, title, description, link_url)
    values (v_id, auth.uid(), trim(p_title), trim(p_description), p_link_url);
  else
    insert into public.help_requests (id, author_id, title, description, link_url)
    values (v_id, auth.uid(), trim(p_title), trim(p_description), p_link_url);
  end if;

  return v_id;
end;
$$;

comment on function public.create_feed_listing is
  'Atomically creates an Opportunity or Help Request feed item, branching
   internally on p_kind — the single creation entry point for both kinds.
   security invoker — grants no privilege the caller did not already have
   for their own rows; RLS on every underlying table still applies exactly
   as if the client had inserted each row itself. p_visibility is a real
   caller choice (network or discoverable), unlike create_recommendation''s
   hardcoded default.';

grant execute on function public.create_feed_listing(text, text, text, text, text, text, uuid) to authenticated;
revoke execute on function public.create_feed_listing(text, text, text, text, text, text, uuid) from anon;
revoke execute on function public.create_feed_listing(text, text, text, text, text, text, uuid) from public;
