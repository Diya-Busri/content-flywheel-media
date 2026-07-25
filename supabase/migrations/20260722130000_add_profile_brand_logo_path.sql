-- Zolop: Year 1 Phase 2 (Task 2.5) — Creator/Business identity plumbing.
--
-- Schema only, inert until Phase 8: adds brand_logo_path, wires it through
-- profiles_public and get_profile_by_username exactly like avatar_path/
-- banner_path, but no UI reads or writes it yet — there is no account-mode
-- concept in the app today. This is the same "add the column and its
-- public-projection plumbing, leave it unused" discipline already applied
-- to country_code/preferred_language. Reuses Task 2.1's bucket and Task
-- 2.2/2.3's upload/replace/remove mechanics when a UI eventually wires it
-- up (via useProfileMediaUpload, extending the ProfileMediaField union) —
-- nothing about that mechanism needs to change to support a third field.

alter table public.profiles
  add column brand_logo_path text;

-- Appended at the very end of the column list, not inserted alongside
-- avatar_path/banner_path — CREATE OR REPLACE VIEW requires every existing
-- column to keep its exact name, type, and position; Task 2.3's own first
-- attempt at this got that wrong (inserting banner_path mid-list) and was
-- corrected before landing. Not repeating that mistake here.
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
  banner_path,
  brand_logo_path
from public.profiles;

-- get_profile_by_username: third and final DROP/CREATE within Phase 2.
-- Return-shape change (new output column) again requires DROP + CREATE,
-- not CREATE OR REPLACE. security definer is carried forward unchanged
-- from Task 2.4 (still required for the profile_links LATERAL join this
-- function already contains) — this task does not revisit that decision,
-- only extends the same already-elevated function with one more plain
-- profiles_public column. The is_blocked_pair filter is untouched.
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
  brand_logo_path text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    pr.id, pr.username, pr.display_name, pr.bio, pr.avatar_path, pr.is_private, pr.created_at, pr.banner_path,
    coalesce(pl.links, '[]'::jsonb) as links,
    pr.brand_logo_path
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

grant execute on function public.get_profile_by_username(text) to authenticated;
revoke execute on function public.get_profile_by_username(text) from anon;
revoke execute on function public.get_profile_by_username(text) from public;
