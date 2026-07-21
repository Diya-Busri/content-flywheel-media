-- Zolop: Phase 7 — AI guidance usage limiter
--
-- Enforces the per-user request cap on ai-guidance (see
-- supabase/functions/ai-guidance) — this is the primary, application-level
-- enforcement mechanism. A separate Anthropic Console spend cap is
-- configured outside this codebase as a global backstop; it is not
-- represented here and does not replace this table.
--
-- Deliberately the minimal possible shape: one row per user, holding only
-- what's needed to enforce a request-count/time-window limit. No prompt,
-- response, category, provider payload, conversation id, model output, or
-- any other content is ever written here — this table exists solely to
-- protect infrastructure cost, not as a usage log or analytics store.
-- Overwritten in place (one row per user, reset/incremented), never
-- appended to — the opposite posture of every append-only consent/
-- notification table elsewhere in this schema, because there is nothing
-- here worth a history of.
--
-- No direct client access at all: RLS is enabled with zero policies, and
-- every grant is revoked, so the table is unreachable from any client
-- role by any path. The only access point is
-- check_and_increment_ai_guidance_usage() below, a security definer
-- function that trusts only auth.uid() (never a client-supplied user id)
-- and hardcodes its own limit/window (never client-supplied parameters —
-- accepting the limit as an argument would let an authenticated caller
-- invoke the function directly with an arbitrarily large limit and defeat
-- the whole point). This is the same "grant nothing directly, wrap the
-- one legitimate mutation in a security definer function" posture already
-- used for create_feed_item_comment after the Phase 5 direct-insert bypass
-- was found and fixed.

create table public.ai_guidance_usage (
  user_id uuid primary key references auth.users (id) on delete cascade,
  window_started_at timestamptz not null default now(),
  request_count int not null default 0
);

comment on table public.ai_guidance_usage is
  'One row per user, holding only a rate-limit window/count — no prompt,
   response, or category is ever stored here. Reachable only through
   check_and_increment_ai_guidance_usage(); no table-level grant exists
   for any client role.';

alter table public.ai_guidance_usage enable row level security;

-- No policies at all: RLS enabled with a default-deny posture is
-- sufficient defense in depth even though every grant below is also
-- revoked — belt and suspenders, matching the notifications/
-- feed_item_comments hardening already applied this project.

revoke all on public.ai_guidance_usage from authenticated, anon, public;

create or replace function public.check_and_increment_ai_guidance_usage()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limit constant int := 10;
  v_window constant interval := interval '24 hours';
  v_user_id uuid := auth.uid();
  v_window_started_at timestamptz;
  v_request_count int;
  v_allowed boolean;
begin
  if v_user_id is null then
    raise exception 'Not authenticated.';
  end if;

  insert into public.ai_guidance_usage (user_id, window_started_at, request_count)
  values (v_user_id, now(), 0)
  on conflict (user_id) do nothing;

  -- Row lock closes the race a plain read-then-write from the caller
  -- would otherwise have (two near-simultaneous requests from the same
  -- user both reading "under limit" before either writes) — the whole
  -- check-and-increment happens as one atomic statement sequence within
  -- this function's single transaction.
  select window_started_at, request_count
    into v_window_started_at, v_request_count
  from public.ai_guidance_usage
  where user_id = v_user_id
  for update;

  if now() - v_window_started_at > v_window then
    v_window_started_at := now();
    v_request_count := 0;
  end if;

  if v_request_count >= v_limit then
    v_allowed := false;
  else
    v_request_count := v_request_count + 1;
    v_allowed := true;
  end if;

  update public.ai_guidance_usage
  set window_started_at = v_window_started_at,
      request_count = v_request_count
  where user_id = v_user_id;

  return v_allowed;
end;
$$;

comment on function public.check_and_increment_ai_guidance_usage is
  'Sole access point for ai_guidance_usage. Atomically checks the caller''s
   current-window request count against a hardcoded limit (10 per 24h),
   increments and returns true if allowed, returns false (without
   incrementing) if the limit is already reached. Takes no parameters —
   the limit/window are fixed in the function body specifically so an
   authenticated caller invoking this directly cannot supply a larger
   limit than the Edge Function does.';

grant execute on function public.check_and_increment_ai_guidance_usage() to authenticated;
revoke execute on function public.check_and_increment_ai_guidance_usage() from anon;
revoke execute on function public.check_and_increment_ai_guidance_usage() from public;
