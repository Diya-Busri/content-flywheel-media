-- Feed Forward: profiles.country_code + profiles.preferred_language
--
-- Both are nullable: the table may already have rows from before this
-- migration (this is an ALTER, not part of the original create), and
-- ALTER TABLE ... NOT NULL against a populated table needs a default —
-- there is no safe default for either field. "Required going forward" is
-- enforced at the app layer instead (signUpSchema), the same pattern
-- already used for username at the insert boundary.
--
-- Neither column is added to public.profiles_public: country isn't needed
-- by any public-facing feature yet, and preferred_language is purely for
-- future localisation. Revisit if/when a public profile-viewing feature
-- needs country.
--
-- Phone number is deliberately NOT stored here. auth.users.phone and
-- auth.users.phone_confirmed_at (built into Supabase Auth, no migration
-- needed) remain the sole source of truth — see the phone verification
-- work in apps/mobile/src/lib/auth-context.tsx.

alter table public.profiles
  add column country_code text,
  add column preferred_language text;

alter table public.profiles
  add constraint profiles_country_code_format
    check (country_code is null or country_code ~ '^[A-Z]{2}$');

alter table public.profiles
  add constraint profiles_preferred_language_format
    check (preferred_language is null or preferred_language ~ '^[a-z]{2,3}$');

comment on column public.profiles.country_code is
  'ISO 3166-1 alpha-2 country code, e.g. GB, US, IN. Not exposed via
   profiles_public — see migration comment for why.';

comment on column public.profiles.preferred_language is
  'ISO 639-1/639-2 language subtag (e.g. en, fr, hi), captured for future
   localisation. Not currently used to render any UI.';

-- No RLS policy changes: the existing self-only policies on public.profiles
-- (auth.uid() = id for select/insert/update) already cover the whole row,
-- including these new columns.
