-- Zolop: generic optional-consent tracking (Phase 0)
--
-- legal_consent_events is intentionally specific to the three required
-- legal documents (terms/privacy/community guidelines) and shouldn't be
-- repurposed for unrelated optional consents. marketing_preferences is a
-- single-purpose mutable table. Neither is a generic model, so this table
-- exists to be the one reusable, versioned, append-only mechanism every
-- future optional consent (starting with content_analysis) plugs into via
-- consent_type, rather than each getting its own dedicated table.
--
-- Append-only, same posture as legal_consent_events: no update or delete
-- policy or grant. "Current" state for a given consent_type is whichever
-- row has the highest seq for that user — seq (a monotonic identity
-- column), not created_at, is the deterministic tiebreaker: two inserts
-- can share a timestamptz value at its clock precision, and ordering by a
-- non-unique column alone leaves ties unspecified.

create table public.consent_events (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  user_id uuid not null references auth.users (id) on delete cascade,
  consent_type text not null check (consent_type in ('content_analysis')),
  granted boolean not null,
  version text,
  source text not null check (source in ('mobile_signup', 'web_signup', 'account_settings')),
  created_at timestamptz not null default now()
);

comment on table public.consent_events is
  'Append-only log of optional, non-legal consent decisions. Adding a new
   consent_type is a small migration extending the check constraint above —
   it never requires a new table. version mirrors LEGAL_VERSIONS'' role (see
   packages/shared/src/consent.ts CONSENT_VERSIONS) for the corresponding
   consent_type. "Current" state = the row with max(seq) per
   (user_id, consent_type).';

create index consent_events_user_type_idx on public.consent_events (user_id, consent_type, seq desc);

alter table public.consent_events enable row level security;

create policy "Users can read their own consent events"
on public.consent_events
for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can insert their own consent events"
on public.consent_events
for insert
to authenticated
with check (auth.uid() = user_id);

-- No update or delete policy or grant: historic consent decisions are
-- immutable by design, same defense-in-depth posture as
-- legal_consent_events.
grant select, insert on public.consent_events to authenticated;
