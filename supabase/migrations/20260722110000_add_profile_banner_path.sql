-- Zolop: Year 1 Phase 2 (Task 2.3) — profile banner: schema, view, and
-- get_profile_by_username extension.
--
-- Unlike avatar_path (already existed before Phase 2), banner_path is a
-- genuine new column — additive, nullable, no default, no format
-- constraint, matching avatar_path's own shape exactly. Reuses the
-- profile-media bucket and its existing INSERT/DELETE/SELECT policies
-- (Task 2.1) unchanged — those policies are keyed on the object path's
-- first segment (the owning user's id), not on which profiles column the
-- app happens to write the resulting path into, so no new storage policy
-- is needed for a second image slot.

alter table public.profiles
  add column banner_path text;

-- profiles_public: CREATE OR REPLACE VIEW is sufficient here (unlike the
-- function below) because Postgres allows extending a view by appending a
-- new column at the end without dropping it, as long as every existing
-- column keeps its name, type, and position.
create or replace view public.profiles_public
with (security_invoker = false)
as
select
  id,
  username,
  display_name,
  bio,
  avatar_path,
  is_private,
  created_at,
  banner_path
from public.profiles;

-- get_profile_by_username's return shape is changing (a new output column),
-- which is a signature change, not a body edit — CREATE OR REPLACE FUNCTION
-- cannot do this (same lesson as create_post/get_opportunity_feed's Task
-- 9.8 history), so this is a genuine DROP + CREATE. The query body's own
-- filtering (username match, is_blocked_pair) is unchanged and still runs
-- first, before banner_path is ever selected — a blocked-either-direction
-- lookup continues to return zero rows, not a row with a null/omitted
-- banner_path, exactly as it already does for avatar_path.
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
  banner_path text
)
language sql
stable
security invoker
set search_path = public
as $$
  select pr.id, pr.username, pr.display_name, pr.bio, pr.avatar_path, pr.is_private, pr.created_at, pr.banner_path
  from public.profiles_public pr
  where lower(pr.username) = lower(p_username)
    and not public.is_blocked_pair(auth.uid(), pr.id);
$$;

grant execute on function public.get_profile_by_username(text) to authenticated;
revoke execute on function public.get_profile_by_username(text) from anon;
revoke execute on function public.get_profile_by_username(text) from public;
