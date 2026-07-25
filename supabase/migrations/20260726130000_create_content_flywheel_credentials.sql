-- Zolop: Phase 11, Task 11.3 — encrypted per-user Content Flywheel credential
--
-- One row per user, holding only the ciphertext of the bearer token the
-- user pastes into Task 11.4's opt-in UI (a token the user generates in
-- Content Flywheel's own dashboard, modelled on that app's existing
-- creator_webhooks pattern) plus two timestamps. No other column exists
-- here — this table is not a general connection/settings table, it is
-- solely the credential's storage.
--
-- Ciphertext, never plaintext: encrypted with extensions.pgp_sym_encrypt
-- using a symmetric key held only in Vault (see the RPCs in
-- 20260726150000, the sole writers/readers of this column). No table-level
-- grant exists for any client role, including service_role — RLS is
-- enabled with zero policies as a second, redundant layer, the same
-- belt-and-suspenders posture ai_guidance_usage and content_flywheel_sync
-- already use. The only access points are store_content_flywheel_credential
-- (insert/update, scoped to auth.uid()), get_content_flywheel_connection_
-- status (existence + connected_at only, never the ciphertext), and
-- decrypt_content_flywheel_credential_for_delivery (service_role only,
-- called one user at a time immediately before an outbound delivery) —
-- all three defined in 20260726150000, all SECURITY DEFINER, all reachable
-- regardless of this table's own empty grant list because they run as the
-- function owner.
--
-- Reconnect posture: store_content_flywheel_credential upserts on
-- (user_id), overwriting token_ciphertext and updated_at but leaving
-- connected_at untouched on conflict — connected_at is "when this user
-- first connected," not "when the token was last replaced." No history of
-- prior tokens is kept; a reconnect simply replaces the one live value.

create table public.content_flywheel_credentials (
  user_id uuid primary key references auth.users (id) on delete cascade,
  token_ciphertext bytea not null,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.content_flywheel_credentials is
  'Task 11.3 — one row per user holding only the pgp_sym_encrypt
   ciphertext of their Content Flywheel bearer token (never plaintext),
   plus connected_at (set once, preserved across reconnect) and
   updated_at. No table-level grant to any role, including service_role;
   RLS enabled with zero policies. Reachable only through
   store_content_flywheel_credential, get_content_flywheel_connection_
   status, and decrypt_content_flywheel_credential_for_delivery (see
   20260726150000) — all SECURITY DEFINER.';

alter table public.content_flywheel_credentials enable row level security;

-- service_role is auto-granted access to new tables independent of any
-- explicit grant — confirmed live in Tasks 11.1/11.2's own verification.
-- Revoked here for the same reason: this table's entire security model
-- depends on being reachable only through the narrow RPCs above, not
-- through any direct table grant to any role.
revoke all on public.content_flywheel_credentials from public, anon, authenticated, service_role;
