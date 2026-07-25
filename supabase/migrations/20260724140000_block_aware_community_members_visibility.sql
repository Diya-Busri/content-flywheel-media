-- Zolop: Phase 9, Task 9.7 — moderation/reporting/blocking compatibility
--
-- Compatibility fix only, not a new feature: community_members' own
-- SELECT policy (Task 9.2) was written before blocking existed in this
-- phase's scope and has never incorporated it. Every other content/
-- interaction surface already composes with is_blocked_pair (Task 8's
-- wire_blocking_into_visibility.sql, and Task 9.5's feed_items_is_
-- visible_to) — community_members' roster is the one remaining choke
-- point that predates that sweep. Left as-is, a blocked pair sharing a
-- community could enumerate each other's membership row directly,
-- violating Task 8's "complete mutual invisibility" commitment once
-- Task 9.8 ever surfaces a member list.
--
-- The only change: the existing policy's USING clause gains
-- `and not is_blocked_pair(auth.uid(), user_id)`, layered on top of the
-- unchanged is_community_member(...) check — the same additive pattern
-- every other blocking integration already uses, never a second
-- visibility implementation. is_community_member itself is untouched, on
-- purpose: it remains the true-membership-fact function create_post's
-- write-authorization and feed_items_is_visible_to's community branch
-- both rely on, and neither should become blocking-aware — a member who
-- is blocked by (or has blocked) someone else in the same community must
-- still be able to post there, and the blocking party must still not see
-- it, exactly as already proven in Tasks 9.5/9.6. Only the roster's own
-- presentation layer narrows here. A user's own row is never affected:
-- is_blocked_pair(auth.uid(), auth.uid()) is always false, since
-- block_user already rejects self-blocking.
--
-- ALTER POLICY, not DROP/CREATE — no signature or dependency change is
-- involved (unlike Task 9.5's feed_items_is_visible_to), so no cascade
-- risk and no grant to reissue. No schema change, no RPC change, no new
-- function, no new grant, no new index.

alter policy "Members can read their community's membership"
on public.community_members
using (
  public.is_community_member(community_id, auth.uid())
  and not public.is_blocked_pair(auth.uid(), user_id)
);
