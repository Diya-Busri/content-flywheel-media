-- Feed Forward: profiles table (Phase: authentication & profiles)
--
-- Scope is deliberately minimal — this is the only table this migration
-- creates. Posts, follows, likes, notifications etc. are future migrations.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  display_name text,
  bio text,
  avatar_path text,
  is_private boolean not null default false,
  date_of_birth date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-zA-Z0-9._]{3,24}$'),
  constraint profiles_bio_length check (char_length(bio) <= 160)
);

comment on table public.profiles is
  'One row per authenticated user. date_of_birth is collected for age
   compliance and must never be exposed publicly — see profiles_public.';

-- Case-insensitive uniqueness: "Alice" and "alice" are the same username.
-- A unique index (rather than the citext extension) keeps this dependency-free.
create unique index profiles_username_lower_idx on public.profiles (lower(username));

-- updated_at maintenance -----------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();

-- Row level security ----------------------------------------------------------
--
-- The base table is intentionally self-only for SELECT: date_of_birth lives
-- here, and RLS cannot hide a single column while exposing the rest of the
-- same row. Anything meant to be publicly readable is exposed instead
-- through profiles_public below, which excludes date_of_birth entirely.

alter table public.profiles enable row level security;

create policy "Users can read their own profile"
on public.profiles
for select
to authenticated
using (auth.uid() = id);

create policy "Users can insert their own profile"
on public.profiles
for insert
to authenticated
with check (auth.uid() = id);

create policy "Users can update their own profile"
on public.profiles
for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

-- No delete policy: self-serve row deletion is intentionally unsupported.
-- Account deletion goes through the delete-account edge function (service
-- role), which deletes the auth.users row; this table's foreign key
-- (on delete cascade) removes the profile as a consequence.

grant select, insert, update on public.profiles to authenticated;

-- Public-safe view --------------------------------------------------------
--
-- Explicitly NOT security_invoker: this view runs as its owner (which
-- bypasses the self-only RLS policy above by design) so that public,
-- non-sensitive columns are readable by anyone — e.g. username-availability
-- checks and future profile-viewing screens. date_of_birth is never
-- selected here.

create view public.profiles_public
with (security_invoker = false)
as
select
  id,
  username,
  display_name,
  bio,
  avatar_path,
  is_private,
  created_at
from public.profiles;

comment on view public.profiles_public is
  'Public-safe projection of profiles. Excludes date_of_birth. Use this for
   any lookup of a profile that is not the current user (e.g. username
   availability checks) instead of querying profiles directly.';

grant select on public.profiles_public to anon, authenticated;

-- Username availability -----------------------------------------------------
--
-- Not implemented as an ILIKE query against profiles_public: usernames may
-- contain "_", which ILIKE treats as a single-character wildcard, so a
-- literal ILIKE match would silently return false positives/negatives.
-- security definer lets this run against the self-only-RLS base table
-- while returning nothing but a boolean.

create or replace function public.username_available(check_username text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (
    select 1 from public.profiles where lower(username) = lower(check_username)
  );
$$;

grant execute on function public.username_available(text) to anon, authenticated;
