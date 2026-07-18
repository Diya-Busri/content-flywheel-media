-- Feed Forward: legal consent tracking + marketing preferences
--
-- Two tables, per the approved design:
--
-- legal_consent_events: immutable, append-only. One row per legal
-- acceptance event (created once at sign-up; architecturally ready for a
-- future "terms changed, please re-accept" flow, though nothing writes a
-- second row for a given user in this phase). marketing_email_opt_in here
-- is a snapshot of the user's choice at THIS moment — historical, not
-- live. RLS allows select/insert of a user's own rows only; there is
-- deliberately no update or delete policy, and no update/delete grant, so
-- historic acceptance can never be edited via the client API.
--
-- marketing_preferences: mutable, one row per user. This is the table a
-- future marketing email provider would query ("give me everyone who
-- opted in"), never legal_consent_events. Changing it never touches
-- legal_consent_events.
--
-- Neither table is exposed to anon or added to any public view — consent
-- records are private to the user they belong to, same as country_code,
-- date_of_birth, and phone stay off profiles_public.

create table public.legal_consent_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  terms_version text not null,
  privacy_version text not null,
  community_guidelines_version text not null,
  accepted_at timestamptz not null default now(),
  country_code text,
  marketing_email_opt_in boolean not null,
  marketing_consent_updated_at timestamptz not null default now(),
  source text not null,
  created_at timestamptz not null default now(),
  constraint legal_consent_events_country_code_format
    check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  constraint legal_consent_events_source
    check (source in ('mobile_signup', 'web_signup', 'account_settings'))
);

comment on table public.legal_consent_events is
  'Immutable audit log of legal acceptance events. One row per event —
   never updated after insertion. marketing_email_opt_in is a snapshot of
   the choice made at this specific event, not the user''s current
   preference; see marketing_preferences for that.';

create index legal_consent_events_user_id_idx on public.legal_consent_events (user_id, created_at desc);

alter table public.legal_consent_events enable row level security;

create policy "Users can read their own legal consent events"
on public.legal_consent_events
for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can insert their own legal consent events"
on public.legal_consent_events
for insert
to authenticated
with check (auth.uid() = user_id);

-- No update or delete policy: historic acceptance events are immutable by
-- design. Only select/insert are granted below — update/delete are
-- withheld entirely (not just left to RLS) as defense in depth.
grant select, insert on public.legal_consent_events to authenticated;

-- marketing_preferences -------------------------------------------------------

create table public.marketing_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  marketing_email_opt_in boolean not null default false,
  marketing_consent_updated_at timestamptz not null default now(),
  source text not null,
  created_at timestamptz not null default now(),
  constraint marketing_preferences_source
    check (source in ('mobile_signup', 'web_signup', 'account_settings'))
);

comment on table public.marketing_preferences is
  'Current, mutable marketing email preference — one row per user. This is
   the table a future marketing email provider queries. Updating it never
   modifies legal_consent_events.';

alter table public.marketing_preferences enable row level security;

create policy "Users can read their own marketing preference"
on public.marketing_preferences
for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can insert their own marketing preference"
on public.marketing_preferences
for insert
to authenticated
with check (auth.uid() = user_id);

create policy "Users can update their own marketing preference"
on public.marketing_preferences
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- No delete policy: account deletion cascades via the auth.users FK
-- instead of self-serve row deletion.
grant select, insert, update on public.marketing_preferences to authenticated;

-- Atomic profile + consent creation -------------------------------------------
--
-- security invoker (not definer): this function runs as the calling user,
-- so every insert below is still subject to the RLS policies above exactly
-- as if the client had run them directly — no privilege escalation. Its
-- only job is atomicity: the profile and legal_consent_events inserts
-- commit together or not at all, so a profile can never exist without a
-- matching legal acceptance event.
--
-- marketing_preferences is the one deliberate exception: it's wrapped in
-- its own exception handler so that if it fails for a transient/non-
-- critical reason, sign-up still succeeds — profile creation and legal
-- acceptance are the critical path, not the marketing row. If it does
-- fail, no row exists in marketing_preferences for this user; every read
-- path treats a missing row as "not opted in" (never silently defaults to
-- opted-in), and Account Settings can create/update it later.

create or replace function public.create_profile_with_consent(
  p_username text,
  p_display_name text,
  p_bio text,
  p_is_private boolean,
  p_date_of_birth date,
  p_country_code text,
  p_preferred_language text,
  p_terms_version text,
  p_privacy_version text,
  p_community_guidelines_version text,
  p_marketing_email_opt_in boolean,
  p_source text
)
returns jsonb
language plpgsql
security invoker
as $$
declare
  v_profile public.profiles;
  v_marketing_recorded boolean := true;
begin
  insert into public.profiles (
    id, username, display_name, bio, is_private, date_of_birth, country_code, preferred_language
  )
  values (
    auth.uid(), p_username, p_display_name, p_bio, p_is_private, p_date_of_birth, p_country_code, p_preferred_language
  )
  returning * into v_profile;

  insert into public.legal_consent_events (
    user_id, terms_version, privacy_version, community_guidelines_version,
    country_code, marketing_email_opt_in, source
  )
  values (
    auth.uid(), p_terms_version, p_privacy_version, p_community_guidelines_version,
    p_country_code, p_marketing_email_opt_in, p_source
  );

  begin
    insert into public.marketing_preferences (user_id, marketing_email_opt_in, source)
    values (auth.uid(), p_marketing_email_opt_in, p_source);
  exception when others then
    v_marketing_recorded := false;
  end;

  return jsonb_build_object(
    'profile', to_jsonb(v_profile),
    'marketing_recorded', v_marketing_recorded
  );
end;
$$;

comment on function public.create_profile_with_consent is
  'Atomically creates a profile row and its immutable legal acceptance
   event. Runs as the calling user (security invoker) — existing RLS
   insert policies on all three tables still apply, so this grants no
   privilege the caller did not already have for their own account. Only
   the marketing_preferences insert is best-effort; see body comment.';

-- Callable by any authenticated user, but only ever affects their own
-- account — RLS on each underlying table (auth.uid() = id / user_id) is
-- what actually restricts that, not this grant.
grant execute on function public.create_profile_with_consent(
  text, text, text, boolean, date, text, text, text, text, text, boolean, text
) to authenticated;

-- Minimum age enforced in the database too, not only client-side -------------
--
-- Mirrors dateOfBirthSchema's MIN_AGE_YEARS = 13 in
-- packages/shared/src/validation.ts. This is a beta-phase floor, not a
-- claim that 13 is the legally correct minimum age in every jurisdiction —
-- see Terms of Service, "Account eligibility and minimum age".

alter table public.profiles
  add constraint profiles_minimum_age_beta
    check (date_of_birth is null or date_of_birth <= (current_date - interval '13 years')::date);
