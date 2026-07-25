-- Zolop: Phase 11, Task 11.3 — content_flywheel consent type
--
-- consent_events.consent_type's own migration comment (20260719120200)
-- describes exactly this extension mechanism: "Adding a new consent_type
-- is a small migration extending the check constraint above — it never
-- requires a new table." This is that migration, for the opt-in that
-- Task 11.4's UI will collect before any of a user's content becomes
-- eligible for Content Flywheel export.
--
-- No row is inserted here — this migration only makes 'content_flywheel'
-- a legal value. Task 11.4's opt-in UI is what will actually insert
-- consent_events rows with this consent_type; Task 11.3's own claim RPC
-- (see 20260726160000) reads the latest such row per user as one of its
-- four eligibility gates, but neither writes nor requires it to exist for
-- any other feature.
--
-- Rewritten as consent_type = any (array[...]), matching this same
-- table's own source column immediately below it, rather than extending
-- the prior single-value equality form — purely a style alignment within
-- one table, no behavioural difference for the existing 'content_analysis'
-- value.

alter table public.consent_events
  drop constraint consent_events_consent_type_check;

alter table public.consent_events
  add constraint consent_events_consent_type_check
  check (consent_type = any (array['content_analysis', 'content_flywheel']));
