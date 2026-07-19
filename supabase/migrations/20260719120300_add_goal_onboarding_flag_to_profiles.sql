-- Zolop: goal-onboarding completion flag (Phase 0)
--
-- Goal and intent capture (see user_goals/user_intents) happens after
-- profile creation but must remain fully skippable — nothing should force
-- a user back into it every session once they've seen or dismissed it.
-- This column is that signal: RootNavigator's guards use it alongside
-- profile existence to decide when onboarding is actually complete.
-- Nullable, no default — unset means "hasn't gone through this step yet".

alter table public.profiles
  add column goal_onboarding_completed_at timestamptz;

comment on column public.profiles.goal_onboarding_completed_at is
  'Set once the user finishes or explicitly skips goal/intent capture. Not
   exposed via profiles_public — purely a client-side navigation signal,
   not public information.';

-- No RLS changes: the existing self-only policies on public.profiles
-- already cover this column.
