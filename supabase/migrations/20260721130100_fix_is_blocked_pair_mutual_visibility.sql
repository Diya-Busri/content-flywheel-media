-- Zolop: Phase 8 bug fix — make is_blocked_pair actually mutual
--
-- is_blocked_pair was declared security invoker, so its internal query
-- against blocks ran under the *caller's* privileges and RLS, not the
-- function owner's. blocks' only SELECT policy is "auth.uid() =
-- blocker_id" (blocker-only, by design — see create_blocks.sql). That
-- means the row recording "A blocked B" was only ever visible to a
-- caller whose auth.uid() is A. Every other visibility/interaction/
-- notification check in the schema calls is_blocked_pair with the
-- *current viewer* as one of the two ids (see
-- wire_blocking_into_visibility.sql), so when B — the blocked party —
-- triggered one of those checks, RLS silently hid the real row from B's
-- own session and the function returned false. Only the blocker's view
-- was ever actually restricted; B could still open A's profile, find A
-- in search, and so on — the opposite of the "complete mutual
-- invisibility" this function exists to provide.
--
-- Fixed the same way block_user/unblock_user/blocks_remove_follows
-- already are: security definer, so the lookup runs as the function
-- owner and sees every row in blocks regardless of which of the two
-- parties is calling, then applies the exact same symmetric OR condition
-- as before — no change to the matching logic itself, only to whose
-- privileges the underlying SELECT runs under. This does not reopen
-- direct client access to blocks: RLS and grants on the table itself are
-- completely unchanged, so a client querying blocks directly is exactly
-- as restricted as before. The only thing that changes is that this one
-- internal, side-effect-free boolean predicate — it returns true/false
-- only, never row contents, for a pair of ids the caller already knows —
-- can now see both directions of a block.
--
-- Also fixes a latent secondary bug with the same root cause: anon's
-- table-level SELECT grant on blocks was separately revoked (see
-- fix_blocks_anon_select_grant.sql), which left an anon caller of this
-- security-invoker function hard-erroring with permission denied instead
-- of returning false, contradicting the function's own original comment
-- claiming anon-safety. security definer removes the dependency on the
-- caller's own table grant entirely, so anon callers now work exactly as
-- originally intended.

create or replace function public.is_blocked_pair(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = p_a and blocked_id = p_b)
       or (blocker_id = p_b and blocked_id = p_a)
  );
$$;

comment on function public.is_blocked_pair is
  'True if either p_a has blocked p_b or p_b has blocked p_a. security
   definer so it sees both directions of a block regardless of which
   party is calling — see this migration''s header for why security
   invoker made this only work for the blocker. The one reusable rule
   wired into every content/interaction/notification visibility check —
   see wire_blocking_into_visibility.sql for every call site.';
