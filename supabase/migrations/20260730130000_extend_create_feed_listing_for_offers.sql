-- Zolop: Phase 14, Task 14.1/14.3 — extend create_feed_listing for offers
--
-- Body-only change, same signature: p_kind is already plain text,
-- validated inside the function body via `if p_kind not in (...)`, not
-- by the parameter's own type — extending the allowed-kind list is not a
-- signature change, matching this codebase's own established "is this a
-- return/parameter shape change, or a body-only one" distinction.
--
-- Reused rather than a new dedicated create_offer RPC — offers are, at
-- the creation-mechanics level, exactly one more listing kind sharing
-- feed_items + a title/description detail table, the same shape
-- opportunity/help_request already share this one function for. The
-- offer-specific differences (no link_url, an eligibility check) are
-- expressed as conditional branches inside the existing function, the
-- same way its own goal_category/link_url validation is already
-- conditionally applied today.
--
-- Eligibility (Task 14.3): checked here, server-side, at creation time
-- only — never a standing/permanent grant, and never re-validated
-- against already-created offers if account_mode later changes (an
-- already-created offer is immutable regardless of its author''s current
-- mode, per the approved architecture). Reading the caller''s own
-- account_mode needs no privilege elevation — self-read is already
-- permitted under profiles'' existing RLS, and this function remains
-- SECURITY INVOKER, unchanged.
--
-- Eligibility rule (creator or business, not personal) is an
-- architectural recommendation, not something the original roadmap
-- specification states — flagged here in the same terms as the
-- architecture review that approved it, so this remains discoverable at
-- the point of enforcement, not only in planning history.
--
-- p_link_url is rejected outright for p_kind = 'offer', not silently
-- ignored — an internally-listed offer has no link_url column to store
-- it in, and silently dropping a caller-supplied value would be a worse
-- failure mode than an explicit, immediate rejection.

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
set search_path to 'public'
as $function$
declare
  v_id uuid := coalesce(p_id, gen_random_uuid());
  v_account_mode text;
begin
  if p_kind not in ('opportunity', 'help_request', 'offer') then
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

  if p_kind = 'offer' then
    if p_link_url is not null then
      raise exception 'Offers cannot include a link.';
    end if;

    select account_mode into v_account_mode from public.profiles where id = auth.uid();
    if v_account_mode is null or v_account_mode not in ('creator', 'business') then
      raise exception 'Only creator or business accounts can create offers.';
    end if;
  else
    if p_link_url is not null and p_link_url !~* '^https?://' then
      raise exception 'Link must be a valid http(s) URL.';
    end if;
  end if;

  if p_visibility not in ('network', 'discoverable') then
    raise exception 'Unknown visibility.';
  end if;

  insert into public.feed_items (id, kind, author_id, visibility, goal_category)
  values (v_id, p_kind, auth.uid(), p_visibility, p_goal_category);

  if p_kind = 'opportunity' then
    insert into public.opportunities (id, author_id, title, description, link_url)
    values (v_id, auth.uid(), trim(p_title), trim(p_description), p_link_url);
  elsif p_kind = 'help_request' then
    insert into public.help_requests (id, author_id, title, description, link_url)
    values (v_id, auth.uid(), trim(p_title), trim(p_description), p_link_url);
  else
    insert into public.offers (id, author_id, title, description)
    values (v_id, auth.uid(), trim(p_title), trim(p_description));
  end if;

  return v_id;
end;
$function$;

comment on function public.create_feed_listing is
  'Shared creation RPC for opportunity/help_request/offer (Task 14.1/
   14.3 added the offer branch). Offers reject a non-null p_link_url
   outright (internally-listed, no link_url column) and require the
   caller''s own account_mode to be creator or business, checked here at
   creation time only — never re-validated against an already-created
   offer if account_mode later changes. Eligibility rule is an
   architectural recommendation (roadmap silent on this point), not a
   sourced requirement. Same signature, same SECURITY INVOKER posture,
   same grants as before this migration.';
