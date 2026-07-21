-- Zolop: Phase 9, Task 9.4 bug fix (part 2) — restore status-only update
--
-- The previous migration's table-level `revoke update on
-- feed_item_comments from authenticated` closed the acknowledged_at/body
-- tampering gap, but verification immediately after showed it also
-- broke the legitimate soft-delete path (status update) — confirmed
-- empirically, not assumed: a table-level REVOKE UPDATE removed the
-- previously separate column-level grant (status) too, not just the
-- table-level ACL entry my mental model expected it to isolate.
--
-- Re-asserting the column-scoped grant restores exactly the original,
-- intended shape: authenticated can update status only, nothing else —
-- the same statement already in create_feed_item_engagement.sql,
-- reissued because the revoke above cleared it.

grant update (status) on public.feed_item_comments to authenticated;
