-- Zolop: Phase 5 — retire the legacy, post-only comments table
--
-- comments (post_id-scoped, predates the Opportunity Feed) and
-- feed_item_comments (feed_item_id-scoped, generic) have coexisted since
-- Progress Updates shipped, with zero rows in either — comments were never
-- creatable client-side on any kind ("Commenting isn't available yet." is
-- hard-coded everywhere a comment icon appears). feed_item_comments is the
-- one table built for the actual architecture (kind-agnostic, already
-- proven under Progress Update and Recommendation), so it becomes the
-- single implementation. Because posts.id IS feed_items.id (the composite
-- FK from Phase 2), feed_item_comments already works correctly for Post
-- content with no changes of its own.
--
-- Confirmed live immediately before writing this migration: both tables
-- have 0 rows. This is a zero-data-loss drop.
--
-- Dropping comments cascades its own two triggers
-- (comments_bump_comment_count_insert/_delete) and its own RLS policies —
-- nothing else needs an explicit drop for those. bump_post_counter()
-- itself is untouched: it's shared with likes/bookmarks/reposts, all
-- out of scope for this phase.

drop table public.comments;

alter table public.posts drop column comment_count;
