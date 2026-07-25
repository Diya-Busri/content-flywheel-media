-- Zolop: Phase 8, Task 8.4 — public exposure of account_mode
--
-- profiles_public gains account_mode (safe append — existing columns
-- keep their position). get_profile_by_username's 5th DROP/CREATE cycle
-- on this function adds it to the return shape, read the same way every
-- other profiles_public column already is. The existing
-- not is_blocked_pair(auth.uid(), pr.id) filter is untouched — it's
-- evaluated identically regardless of which columns are selected — but,
-- per this function's own established rigor (every prior cycle required
-- explicit re-verification), the blocked-pair guarantee is re-confirmed
-- directly in this migration's own verification, not inferred from "the
-- filter line didn't change."
--
-- search_users (setof profiles_public, select *) will now also return
-- account_mode — intended, not a regression: Task 8.1 deliberately kept
-- account_mode off profiles_public specifically so search stayed
-- unaffected until this task made public exposure the actual goal.

create or replace view public.profiles_public as
select
  id,
  username,
  display_name,
  bio,
  avatar_path,
  is_private,
  created_at,
  banner_path,
  brand_logo_path,
  account_mode
from public.profiles;

drop function public.get_profile_by_username(text);

create function public.get_profile_by_username(p_username text)
returns table (
  id uuid,
  username text,
  display_name text,
  bio text,
  avatar_path text,
  is_private boolean,
  created_at timestamptz,
  banner_path text,
  links jsonb,
  brand_logo_path text,
  account_mode text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    pr.id, pr.username, pr.display_name, pr.bio, pr.avatar_path, pr.is_private, pr.created_at, pr.banner_path,
    coalesce(pl.links, '[]'::jsonb) as links,
    pr.brand_logo_path,
    pr.account_mode
  from public.profiles_public pr
  left join lateral (
    select jsonb_agg(
      jsonb_build_object('id', l.id, 'url', l.url, 'label', l.label, 'position', l.position)
      order by l.position
    ) as links
    from public.profile_links l
    where l.profile_id = pr.id
  ) pl on true
  where lower(pr.username) = lower(p_username)
    and not public.is_blocked_pair(auth.uid(), pr.id);
$$;

revoke execute on function public.get_profile_by_username(text) from public;
grant execute on function public.get_profile_by_username(text) to authenticated;
