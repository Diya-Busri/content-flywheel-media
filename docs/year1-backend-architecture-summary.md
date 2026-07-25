# Zolop — Year 1 Backend Architecture Summary

**Status:** Phases 1–14 implementation-complete. This document is a reference snapshot of the live backend as of the end of Phase 14, written before any Year 2 work begins. It reflects the live, linked Supabase project's actual schema (queried directly via `pg_catalog`/`information_schema`, not reconstructed from migration history alone) plus the 128 migration files that produced it.

Do not revisit Phases 1–14 based on this document alone — if something here looks wrong, verify against the live database first (see §12), the same discipline this whole build followed.

---

## 1. Architecture overview

**Major backend domains** (each a cluster of tables + RPCs, roughly one per phase):

- **Identity & consent** — `profiles`, `profile_links`, legal/marketing consent (`legal_consent_events`, `consent_events`, `marketing_preferences`).
- **Goals & personalization** — `user_goals`, `user_intents`, `user_memory`, `user_obstacles`, action plans (`action_plans`, `action_plan_items`).
- **Core content & feed** — `feed_items` (polymorphic envelope) + seven kind-specific detail tables, engagement tables (`likes`, `bookmarks`, `feed_item_bookmarks`, `reposts`, `feed_item_comments`), notifications, moderation (`blocks`, `reports`).
- **Communities & Idea Polls** — `communities`, `community_members`, `polls`, `poll_responses`, `poll_media`.
- **Content Flywheel integration** — `content_flywheel_credentials`, `content_flywheel_sync`, the `publishable_content` view, a scheduled edge function, and a downstream Next.js app (`content-flywheel-app`).
- **Analytics** — `app_events` (generic client-event log), `progress_events` (internal instrumentation), the `core_loop_engagement_by_cohort` view.
- **Offers** (Phase 14) — `offers`, `offer_hides`.

**How the system is structured:**

- **One Supabase Postgres project**, no separate application server. Every mutation and every non-trivial read goes through a named PL/pgSQL RPC (`create_post`, `get_opportunity_feed`, `record_app_event`, …) or, for a small set of simple owner-scoped actions (like/bookmark/hide), a direct client `.insert()`/`.delete()` against a table whose RLS policy is itself the entire authorization check. There is no ORM layer and no server-side Next.js/Node API sitting between the client and Postgres for Zolop itself.
- **Row-Level Security (RLS) is the default authorization mechanism**, not an afterthought — every table has `rls_enabled = true`. `SECURITY DEFINER` functions are the deliberate, narrow exception, used only when RLS genuinely cannot express the required access (see §4).
- **`feed_items` is the polymorphic spine.** One row per content item of any kind, holding only kind-agnostic fields (author, status, visibility, scoring tags, timestamps). Kind-specific data lives in a same-`id` detail table (`posts`, `polls`, `opportunities`, `help_requests`, `progress_updates`, `recommendations`, `offers`). Every feed-shaped RPC (`get_opportunity_feed`, `get_profile_feed`, `search_feed_items`) is a `UNION ALL` of one arm per kind, each joining `feed_items` to its own detail table.
- **`packages/shared`** is the single source of truth for enums/constants (`FEED_ITEM_KINDS`, `GOAL_CATEGORY_SLUGS`, `APP_EVENT_TYPES`, …) and feature flags, consumed by both `apps/mobile` and `apps/web`. Every closed-vocabulary column (`kind`, `status`, `event_type`, …) is enforced twice: once by a Postgres `CHECK` constraint (authoritative), once by a matching TypeScript union (developer-facing, kept in sync by hand, documented as an accepted drift risk).

**How the main parts interact (also see the Mermaid diagram in the appendix):**

1. `apps/mobile` (the primary product surface) calls Supabase RPCs directly via the `supabase-js` client, authenticated via Supabase Auth JWTs. No mobile code ever performs a raw `.update()`/`.insert()` against a table that has a corresponding mutation RPC — the codebase's own convention, confirmed by repo-wide grep at multiple points in this build.
2. Every RPC either runs as the caller (`SECURITY INVOKER`, the default posture — RLS applies exactly as if the client had queried the tables directly) or, for a documented, narrow set of cases, as the function owner (`SECURITY DEFINER`, RLS bypassed *inside that function only*, with the function body itself re-implementing the necessary scoping).
3. A background path exists independently of any client request: `pg_cron` → `pg_net` → the `content-flywheel-export` Edge Function → a small set of `service_role`-only RPCs → an external Next.js app's webhook route. This path currently has its schedule **disabled** (see §9).
4. Client-visible analytics (`app_events`) and internal instrumentation (`progress_events`) are both append-only logs, written exclusively through narrow RPCs, never by direct client insert.

---

## 2. Database inventory

39 tables, all with RLS enabled. Grouped by role:

### Core identity / consent
| Table | Purpose |
|---|---|
| `profiles` | One row per authenticated user. Holds `date_of_birth` (never public — see `profiles_public`), `account_mode` (`personal`\|`creator`\|`business`), locale fields. |
| `profile_links` | Up to 5 external links per profile (DB-enforced max via trigger), never independently readable by anyone but the owner. |
| `legal_consent_events` | Immutable audit log of ToS/Privacy/Guidelines acceptance. |
| `consent_events` | Append-only optional-consent log (`content_analysis`, `content_flywheel`). "Current" state = row with `max(seq)` per `(user_id, consent_type)`. |
| `marketing_preferences` | Current, mutable marketing email opt-in — distinct from the immutable `legal_consent_events` snapshot. |

### `feed_items` + detail tables (one per content kind)
| Table | Kind | Notes |
|---|---|---|
| `feed_items` | (envelope) | Polymorphic. `kind` check-constrained to 7 values. `community_id` only valid when `kind='post'`. |
| `posts` | `post` | Only client-updatable columns: `format`/`caption`/`status`; counters are trigger-maintained. |
| `polls` | `poll` | No local `author_id` (read via `feed_items` join). `closed_at` nullable — two-state lifecycle only, no reopen. |
| `opportunities` | `opportunity` | Immutable once posted, has `link_url`. |
| `help_requests` | `help_request` | Immutable once posted, has `link_url`. Structurally identical to `opportunities` today but deliberately a separate table (documented divergence-readiness). |
| `progress_updates` | `progress_update` | Immutable once posted; `goal_label` snapshotted, not live-joined. |
| `recommendations` | `recommendation` | Immutable once posted; always `visibility = 'discoverable'`. |
| `offers` | `offer` | Internally listed (no `link_url`). Sole mutable field is `status` (`active`\|`archived`), changed only via `set_offer_status`. No delete policy — archive, never remove. |

### Content-kind media/response detail tables
`post_media`, `progress_update_media`, `poll_media` (reuses the `recommendation-media` bucket — no dedicated poll bucket), `poll_responses` (fixed vocabulary `yes`\|`maybe`\|`no`\|`feedback`, immutable once cast).

### Relationship / state tables
| Table | Purpose |
|---|---|
| `follows` | `pending`\|`accepted`. Initial status set by trigger based on the followee's privacy. |
| `blocks` | Directional storage, mutual effect via `is_blocked_pair()`. Only the blocker can read their own rows. |
| `likes`, `bookmarks` | Post-scoped engagement (legacy, pre-`feed_items`-generic). |
| `feed_item_bookmarks` | Generic, cross-kind bookmark — the one every non-post kind's Save reuses. |
| `feed_item_comments` | Generic, cross-kind comment thread. Soft-delete via `status`. |
| `reposts` | One repost per `(post, user)`, optional quote comment. Not yet surfaced as feed entries. |
| `communities`, `community_members` | Owner/member only model. `role` check-constrained to `owner`\|`member`. |
| `offer_hides` | Reversible per-user "hide" — existence of the row is the fact itself (mirrors `community_members`' own convention). |
| `notifications` | System/actor-authored, no client insert path — every row is trigger- or admin-authored. |

### Analytics / event tables
| Table | Purpose |
|---|---|
| `app_events` | Task 12.2 — general-purpose, append-only client-event log. `event_type` is a closed, migration-extended registry (currently `weekly_review_viewed`, `offer_impression`, `offer_click`). Duplicates intentional (a log, not a state table). Sole write path: `record_app_event()`. |
| `progress_events` | Internal instrumentation only — the numerator half of the "core loop" proxy metric. No client insert path (trigger-authored). |
| `ai_guidance_usage` | One row per user, rate-limit window/count only — no prompt/response content ever stored. |

### Integration-specific tables (Content Flywheel, Phase 11)
| Table | Purpose |
|---|---|
| `content_flywheel_credentials` | One row per user, `pgp_sym_encrypt` ciphertext of a bearer token only — **zero table-level grant to any role, including `service_role`**; reachable exclusively through 3 `SECURITY DEFINER` RPCs. |
| `content_flywheel_sync` | Durable per-`feed_item_id` export lifecycle row (`pending`\|`in_progress`\|`succeeded`\|`failed`). **Zero grant to any role** — RLS enabled with zero policies, a redundant default-deny layer on top of the missing grant. |

### Moderation
`reports` — no client SELECT policy at all (not even the reporter can read their own report back); `reported_feed_item_id`/`reported_user_id`/`reported_comment_id` mutually exclusive per `kind`, enforced by a `CHECK`.

### Important constraints worth knowing before touching this schema
- `feed_items_kind_check` — was **not** additive for `'offer'` (unlike `poll`/`opportunity`/`help_request`, pre-reserved from the first migration); required an actual `DROP CONSTRAINT`/`ADD CONSTRAINT`. Adding an 8th kind will require the same.
- `feed_items_community_id_kind_check` — `community_id IS NULL OR kind = 'post'`. Only posts can carry a community.
- `offers_status_check`, `action_plans_status_check` — both `active`\|`archived`, independent kind-specific status columns, deliberately not folded into `feed_items.status`.
- `app_events_event_type_check` / `progress_events_event_type_check` / `consent_events_consent_type_check` / `reports_reason_check` — every one of these closed-vocabulary check constraints has a hand-maintained TypeScript twin in `packages/shared`. There is no single source of truth mechanically enforcing the two stay in sync.

---

## 3. RPC and function inventory

85 functions in `public`. Organized by domain. `INVOKER` = runs as caller, RLS applies normally. `DEFINER` = runs as function owner, RLS bypassed inside the function body only.

### Identity / profile
| Function | Security | Callers | Side effects |
|---|---|---|---|
| `create_profile_with_consent` | INVOKER | authenticated | Atomically creates `profiles` + `legal_consent_events` (+ best-effort `marketing_preferences`). |
| `get_profile_by_username` | DEFINER | anyone | Block-aware; the sole block-checked lookup path for another user's profile. |
| `username_available` | DEFINER | anyone | — |
| `profile_links_enforce_max_five` | INVOKER | (trigger) | Rejects a 6th link. |
| `set_focus_goal` | INVOKER | authenticated | Atomic; rolls back fully on failure. |

### Content creation (one RPC per kind, all `SECURITY INVOKER`)
`create_post`, `create_progress_update`, `create_recommendation`, `create_feed_listing` (shared by `opportunity`/`help_request`/`offer`), `create_poll`. All grant no privilege beyond what the caller's own RLS already permits.

### Feed / discovery / search — see §5 for full detail
`get_opportunity_feed`, `get_profile_feed`, `search_feed_items`, `get_home_feed`, `get_video_feed`, `search_communities`, `search_users`, `get_suggested_accounts`, `feed_items_is_visible_to`, `post_is_visible_to` — all `SECURITY INVOKER`.

### Engagement / moderation
| Function | Security | Notes |
|---|---|---|
| `create_feed_item_comment` | DEFINER | Gated by `feed_items_is_visible_to()`. |
| `get_feed_item_comments` | INVOKER | Cursor-paginated, block-aware per comment author. |
| `acknowledge_comment` / `unacknowledge_comment` | DEFINER | Author-of-item-only; caller has no direct grant on `acknowledged_at`. |
| `block_user` / `unblock_user` | DEFINER | Idempotent. |
| `blocks_remove_follows` | DEFINER | (trigger) Fires on block insert, removes any existing follow either direction. |
| `is_blocked_pair` | DEFINER | The one reusable rule wired into every visibility check in the schema. |
| `create_report` | INVOKER | Generates its own id explicitly (RETURNING is incompatible with `reports`' zero-SELECT design). |
| `increment_share_count` | DEFINER | Best-effort, silent no-op if the post isn't visible. |

### Notifications (all trigger-authored)
`notifications_on_new_follow`, `notifications_on_new_comment` — both `DEFINER` (caller has zero insert grant on `notifications`). `get_notifications`, `get_unread_notification_count` — `INVOKER`, self-scoped.

### Goals / action plans
`generate_action_plan` (DEFINER — advisory-lock-serialized per goal), `get_action_plan` (INVOKER), `set_action_plan_item_completion` (DEFINER), `action_plan_template_for_stage` (INVOKER, internal-only — execute revoked from every client role), `get_current_direction` (INVOKER, one-statement consistent snapshot), `goal_type_category` (INVOKER).

### Communities
`create_community`, `join_community`, `leave_community`, `set_community_mute`, `is_community_member`, `is_community_muted`, `_create_membership` (internal helper) — all `DEFINER` except `is_community_muted` (INVOKER, no recursion risk unlike `is_community_member`).

### Idea Polls
`close_poll` (INVOKER, owner-only, idempotent, one-way), `respond_to_poll` (INVOKER), `get_poll_analytics` (INVOKER — author-check exists to prevent a misleadingly-partial aggregate, not to widen access).

### Content Flywheel (Phase 11) — see §9
`store_content_flywheel_credential`, `get_content_flywheel_connection_status`, `decrypt_content_flywheel_credential_for_delivery`, `disconnect_content_flywheel_credential`, `claim_content_flywheel_export_batch`, `record_content_flywheel_export_outcome` — all `DEFINER`; the claim/decrypt/record trio is **`service_role`-only**, never granted to `authenticated`.

### Events / analytics (Phase 12) — see §7
`record_app_event` (DEFINER, sole write path), `get_weekly_review` (DEFINER — the one case in this schema of DEFINER being required for a *read*, see §4), `get_weekly_entertainment_engagement` (INVOKER), `progress_events_on_new_progress_update` / `progress_events_on_comment_acknowledged` / `progress_events_on_action_plan_item_completed` (all DEFINER triggers).

### Offers (Phase 14) — see §6
`set_offer_status` (DEFINER — `offers` has no direct UPDATE grant for any role, by design), `get_offer_analytics` (DEFINER — required because `app_events`' RLS has no author-of-referenced-item carve-out).

### Generic infrastructure / triggers
`bump_post_counter` (DEFINER, parameterized via `TG_ARGV`, the sole path that can move `posts`' counter columns), `set_updated_at`, `follows_set_initial_status`, `clear_focus_if_inactive`, `rls_auto_enable` (DEFINER — auto-enables RLS on new tables, a schema-hygiene safety net).

---

## 4. RLS and security model

**Ownership rules.** The dominant pattern across every table is `auth.uid() = <owner column>` (or, for tables with no local owner column — `polls`, `poll_media`, `poll_responses` read access — a join back through `feed_items.author_id`). Client mutation grants are column-scoped where a table has both client- and system-owned columns (e.g. `posts`: client can write `format`/`caption`/`status`; counter columns have no client grant at all, moved only by `bump_post_counter`).

**Visibility rules.** `feed_items_is_visible_to()` is the single canonical predicate reused by every feed RPC and by `feed_items`' own SELECT policy:
1. A block in **either direction** is absolute and checked **first** — overrides everything else, including an otherwise-valid accepted follow.
2. Self is always visible.
3. A community post (`community_id` not null) is visible only to the author or a current community member — via `is_community_member()`, never via follow/discoverable-relevance tiers (community posts opt out of general discovery entirely).
4. An ordinary post uses self / accepted-follow / discoverable-and-relevance-matched logic.

`post_is_visible_to()` is a separate, broader predicate specifically for `get_home_feed` (self / public author / accepted follow, block-aware) — deliberately not merged with `feed_items_is_visible_to()`.

**Blocking/privacy behaviour.** `is_blocked_pair(a, b)` is `SECURITY DEFINER` specifically so it can see both directions of a block regardless of which party is calling (a `SECURITY INVOKER` version would only ever see the calling party's own block rows). This one function is wired into feed visibility, comment visibility, notification delivery, and suggested-accounts exclusion — a change to its logic has schema-wide blast radius. **Reconfirmed live, twice, during this build**: an existing real block between two fixture accounts silently overrode an otherwise-valid accepted follow relationship during both Phase 13 and Phase 14 verification — this is not merely a design intent, it is observed, working behavior.

**Where privileged RPCs are required (the `SECURITY DEFINER` cases, and why each one is justified):**
- The caller has **no grant at all** on the underlying write (`generate_action_plan`, `set_action_plan_item_completion`, `set_community_mute`, `set_offer_status`, notifications triggers, `progress_events_*` triggers, `bump_post_counter`) — DEFINER supplies the table privilege; the function body's own WHERE-clause ownership check remains the actual authorization gate.
- The caller's own RLS-scoped read would be **misleading** if returned directly (`get_poll_analytics`, `get_offer_analytics` — a non-author calling with their own RLS view would see only their own response/event, not the true aggregate; both explicitly re-check authorship before returning anything, and both use one generic not-found-vs-not-author exception to avoid ID enumeration).
- A visibility relationship needs to be **read across both directions or across a relationship the caller doesn't control** (`is_blocked_pair`, `is_community_member` — recursion risk if invoker).
- `get_weekly_review` — the one case of DEFINER being needed for the caller's **own historical data**: a poll-participation join respected `polls`' own third-party visibility RLS, which could hide a poll from a viewer's own review if their relationship to the poll's author changed after they responded. Fixed to DEFINER with an explicit, binding maintenance obligation in its own comment (quoted in §3) that every future query added to this function must stay scoped to the `auth.uid()` captured at entry.
- Content Flywheel's export trio (`claim_content_flywheel_export_batch`, `decrypt_content_flywheel_credential_for_delivery`, `record_content_flywheel_export_outcome`) — `service_role`-only, DEFINER, operating across every user's rows by design (a background batch job, not a per-user request).

**Safeguards against identity or data leakage:**
- `profiles_public` (a `security_invoker` view) is the mandatory public-safe projection — excludes `date_of_birth`. Documented explicitly as "use this instead of querying `profiles` directly" for any non-self lookup.
- `content_flywheel_credentials` — zero grant to any role including `service_role`; every access path is a named, narrow DEFINER function.
- `publishable_content` view — `security_invoker = true`, revoked from `public`/`anon`/`authenticated`/`service_role` explicitly (the last confirmed live to be auto-granted by default — a recurring gotcha this whole build re-learned and re-applied every phase: **Supabase auto-grants `service_role` — and sometimes even `authenticated` — execute/select on a newly created function or table, independent of any explicit grant.** Every migration in this schema follows `revoke all ... from public, anon, authenticated, service_role` then explicitly re-grants only what's needed.
- `reports` — zero SELECT policy, not even for the reporter.
- Poll feedback text is never exposed beyond the responder/poll-author pair, including in the Content Flywheel export payload (aggregate counts only).
- `get_poll_analytics`/`get_offer_analytics` — the shared "generic exception for not-found and not-author" pattern, specifically to avoid ID enumeration.

---

## 5. Feed and discovery architecture

**`feed_items`** — see §1/§2. The envelope every feed RPC unions over, one arm per `kind`.

**Feed RPCs** (all return the same row envelope: id/kind/author/status/visibility/scoring tags/timestamps/payload jsonb):
- **`get_opportunity_feed(p_cursor_page_rank, p_limit, p_kinds)`** — the scored, ranked, interleaved discovery feed. Currently called client-side **only** from Home, hardcoded to `p_kinds = ['post', 'progress_update']` (`HOME_FEED_KINDS`, Phase 9). Its other arms (`opportunity`/`help_request`/`poll`/`offer`) exist, are fully scored, and are verified live — but **no mobile call site currently requests them from this RPC**. Content of those kinds is only ever reached via profile or search.
- **`get_profile_feed(p_author_id, p_cursor_seq, p_limit)`** — one author's history, reverse-chronological, no scoring. The profile-screen counterpart. Includes an `offer` arm that (unlike the discovery feed's own) shows **both active and archived** offers with no `offer_hides` check — the author-management surface.
- **`search_feed_items(p_query, p_limit)`** — simple `ILIKE` across every kind's title/body fields, recency-ordered only, first page only. Deliberately exempt from community-mute suppression (an explicit search is not passive delivery) — the `offer` arm added in Phase 14 follows that same exemption for `offer_hides`.
- **`get_home_feed`**, **`get_video_feed`** — narrower, chronological-only siblings (post-only, and video-format-post-only respectively).

**Scoring formula** (`get_opportunity_feed` only — `get_profile_feed`/`search_feed_items` never score):
```
goal_category match         +3
obstacle/intent/skill match  +2 each
location/language match      +1 each
follows author                +1
recency decay (7-day linear)  up to +1
community membership match    +2   (Phase 13)
unanswered open poll          +1   (Phase 13)
```
No offer-specific term of any kind exists — offers participate using exactly this formula, an explicit, load-bearing architectural decision documented in the offer arm's own migration comment.

**Deterministic tie-breaking:** two-level. `kind_rank = row_number() over (partition by kind order by rank_score desc, created_at desc, seq desc)`, then `page_rank = row_number() over (order by kind_rank asc, rank_score desc, created_at desc, seq desc)`. Pagination cursors on `page_rank` (discovery feed) or raw `seq` (profile feed/search).

**Hide/mute exclusions:**
- `is_community_muted()` — feed-delivery-only suppression for muted communities. Applied in `get_opportunity_feed`/`get_profile_feed`; explicitly **not** applied in `search_feed_items`.
- `offer_hides` — same posture, offer-scoped. Applied in `get_opportunity_feed`'s offer arm (candidate-level exclusion); explicitly **not** applied in `get_profile_feed`'s offer arm (meaningless against an author-scoped candidate set) or `search_feed_items`'s offer arm (mirrors the mute exemption).

**Suggested accounts** — `get_suggested_accounts(p_limit)`: mirrors the discovery feed's weight tiers, applied to *whether a candidate has recently-authored matching content* (30-day lookback), not to individual content items — a structurally different domain, deliberately never merged into `get_opportunity_feed`. Excludes self, already-followed (accepted+pending), blocked either direction, private accounts. Exactly-once-per-candidate by construction (every scoring term is an `EXISTS` check, never a row-multiplying join). Tie-break: `score desc, created_at desc, id asc`.

---

## 6. Content-type inventory

| Kind | Creation RPC | Visibility control | Lifecycle |
|---|---|---|---|
| `post` | `create_post` | `network`/`discoverable`, optional `community_id` (posts only) | `status`: published/deleted/flagged. Client-updatable: format/caption/status. |
| `poll` | `create_poll` | Same as post, no community | Two-state only: launched → closed (`close_poll`, one-way, no reopen). No draft state. |
| `opportunity` | `create_feed_listing` | network/discoverable | Immutable once posted. Has `link_url`. |
| `help_request` | `create_feed_listing` | network/discoverable | Immutable once posted. Has `link_url`. Structurally identical to `opportunity` today, deliberately separate table. |
| `progress_update` | `create_progress_update` | network/discoverable | Immutable once posted (soft-delete via `feed_items.status`, never edited). |
| `recommendation` | `create_recommendation` | Always `discoverable` (hardcoded) | Immutable once posted. |
| `offer` | `create_feed_listing` | network/discoverable | **The only kind with a post-creation mutation path**: `set_offer_status` toggles `active`/`archived`, reversibly. No edit of title/description (deferred, not forbidden). No `link_url` (internally listed). Creation gated server-side to `account_mode in ('creator', 'business')` — an architectural recommendation, the roadmap is silent on eligibility. |

Every kind except `offer` is fully immutable post-creation. `offer` is the first kind in this schema to have any post-creation mutation path at all, and it is deliberately narrow (one status toggle, nothing else).

---

## 7. Event and analytics architecture

**`app_events`** (Phase 12) — general-purpose, append-only. `record_app_event(p_event_type, p_feed_item_id, p_metadata)` is the sole write path, `SECURITY DEFINER`, zero direct table grant (mirrors `check_and_increment_ai_guidance_usage`'s "grant nothing directly, wrap the sole legitimate mutation" posture). Duplicates are intentional — this is a log, not a state table.

**Event registration** — a closed vocabulary (`app_events_event_type_check`), extended by small additive migrations exactly like `consent_events`. Currently: `weekly_review_viewed`, `offer_impression`, `offer_click`. The TypeScript twin (`packages/shared/src/app-events.ts` `APP_EVENT_TYPES`) must be kept in sync by hand.

**Weekly reviews** — `get_weekly_review()`, self-scoped, no parameters. Returns `(period_start, period_end, review jsonb)` — one nested document (`completed_items`, `outstanding_items`, `suggested_next_action`, `poll_participation`, `community_participation`, `progress_summary`), a deliberate single-jsonb-column contract so future sections never require a signature change. `SECURITY DEFINER` with a binding, documented maintenance obligation (see §4).

**Poll analytics** — `get_poll_analytics(p_poll_id)`: author-only aggregate yes/maybe/no/feedback counts, `SECURITY INVOKER` (poll_responses' own RLS already lets a poll's author read every response to it — no elevation needed, unlike offers).

**Offer analytics** — `get_offer_analytics(p_offer_id)`: author-only `(period_start, period_end, impressions, clicks, saved_count, hidden_count)`, all-time-to-date, **no stored CTR** (client computes `clicks/impressions`). `SECURITY DEFINER` (required — `app_events`' RLS is strictly self-only, no author-of-referenced-item carve-out, unlike `poll_responses`).

**Privacy guarantees, consistently applied across every analytics RPC:**
- Never returns or joins to an individual respondent's/viewer's identity — aggregate counts only.
- Same "generic not-found-vs-not-author exception" to avoid ID enumeration (`get_poll_analytics`, `get_offer_analytics`).
- Poll feedback text is never exposed to anyone but the responder, including to the poll's own author.
- "Privacy-preserving matching" (Phase 14's own roadmap phrase) is explicitly documented as **a property of the existing architecture** (anonymous tag-overlap scoring + aggregate-only analytics), not a separate matching subsystem — there is no additional privacy mechanism to inventory beyond what's already described in §4/§5.

---

## 8. Feature flags

Single source of truth: `packages/shared/src/feature-flags.ts`. Every flag defaults to `false` except one. **Every flag gates client/UI reachability only — never server-side computation, ranking, or search.** This was explicitly re-verified and re-stated in each phase's own flag comment (Phase 13/14 comments say it in nearly identical words: "get_opportunity_feed's scoring extension ... is server-side and unconditional — this flag was never meant to gate them, and doesn't").

| Flag | Default | Gates |
|---|---|---|
| `profile_customisation_v1` | **true** | Avatar/banner upload UI, profile-links UI. (Only flag currently on.) |
| `video_posts_v1` | false | Record/select-video entry point in the composer. |
| `video_feed_v1` | false | The dedicated full-screen video feed route. |
| `goal_personalisation_v1` | false | The "current direction" card on Home. |
| `action_plans_v1` | false | The action-plan section on goal-details. |
| `post_purposes_v1` | false | The `PurposeBadge` on feed cards. |
| `creator_business_modes_v1` | false | The account-mode *selector* only — not badge rendering or logo activation, which follow the persisted value regardless. |
| `communities_v1` | false | Every community UI entry point and route. |
| `idea_polls_v1` | false | Poll creation reachability (Create hub entry + composer route). Existing poll content still renders once created, unaffected by this flag. |
| `content_flywheel_v1` | false | The Content Flywheel connection screen/entry point. |
| `weekly_review_v1` | false | The weekly-review screen and its own event recording. Not yet linked from anywhere — navigation placement is a deliberately deferred, separate question. |
| `discovery_v2` | false | Whether search requests community results, and whether suggested-accounts uses the relevance-scored RPC instead of the old unpersonalized query. |
| `offers_v1` | false | Offer creation reachability, `OfferCard` rendering, archive/restore control, analytics screen. |

**Confirmation:** for every flag above, the corresponding server-side RPC/scoring/search logic is unconditional in the database — flipping a flag to `true` only changes what the *client* requests, creates, or renders. No flag gates a `WHERE`, a `CHECK`, or a ranking term.

---

## 9. Background and integration infrastructure

**Scheduled work.** `pg_cron` + `pg_net` extensions are installed. **Zero jobs are currently scheduled** (`cron.job` is empty, live-confirmed) — the one job this schema was built for (`content-flywheel-export`, `*/15 * * * *`) was explicitly unscheduled (`20260726210000_unschedule_content_flywheel_export_cron.sql`) because it went live before its required secrets existed. Re-enabling it is a **manual, one-time, non-migration action** via `supabase/scripts/enable_content_flywheel_export_cron.sql`, gated behind an explicit 7-item readiness checklist (edge function deployed; `SUPABASE_SERVICE_ROLE_KEY`/`CONTENT_FLYWHEEL_CRON_SECRET`/`CONTENT_FLYWHEEL_INGESTION_URL` set as function secrets; matching Vault secrets `content_flywheel_cron_secret` and `content_flywheel_export_function_url`; the downstream app's schema and webhook route deployed). `cron.schedule` is idempotent by job name, so re-running the script is always safe.

**Content Flywheel sync architecture (end-to-end):**
```
cron (disabled) → pg_net POST → content-flywheel-export Edge Function
  → claim_content_flywheel_export_batch()   [service_role, DEFINER]
  → per row: sign media URL (createSignedUrl, 300s TTL, post-media bucket only)
  → decrypt_content_flywheel_credential_for_delivery(author)  [service_role, DEFINER]
  → POST to CONTENT_FLYWHEEL_INGESTION_URL, Bearer = that user's decrypted token
  → record_content_flywheel_export_outcome(id, 'succeeded'|'failed')  [service_role, DEFINER]
→ content-flywheel-app's /api/webhooks/zolop route
  → resolves caller via zolop_connections.token (no Clerk session on this request)
  → replaces every media item's transient signedUrl with its own durable storage reference
  → inserts into zolop_imports, unique(userId, sourceId) as the sole redelivery-idempotency guarantee
```
Eligibility for export is entirely defined by the `publishable_content` view: posts tagged `purpose = 'idea'` + closed polls, both restricted to `visibility = 'discoverable'`. Four independent gates, all required, checked inside `claim_content_flywheel_export_batch` itself: allow-listed by that view, `pending` (or `in_progress` past the stale-reclamation threshold), the author's latest `content_flywheel` consent is `granted = true`, and a credential row exists for that author.

**Secret handling.** `content_flywheel_credentials.token_ciphertext` is `pgp_sym_encrypt`'d with a Vault-held key (`content_flywheel_encryption_key`), fetched by name inside the DB function body, never passed as a parameter. `CONTENT_FLYWHEEL_CRON_SECRET` exists in both Vault (the cron job's own outbound auth header) and as an Edge Function secret (verified on inbound). `CONTENT_FLYWHEEL_INGESTION_URL` was deliberately moved from a DB RPC (`get_content_flywheel_ingestion_url`, since dropped) to a plain Edge Function secret — a post-implementation correction, because that value is used only by the Edge Function, never the SQL/cron side, so a Vault round-trip added complexity with no benefit.

**Retry/reclaim behaviour** — four distinct outcome classes, deliberately non-interchangeable:
| HTTP result | Outcome recorded | Row state after |
|---|---|---|
| 2xx | `succeeded` | terminal |
| 4xx (deterministic rejection) | `failed` | terminal, no auto-retry |
| 5xx / timeout / network error / expired signed URL / decrypt-or-Vault failure | *(none)* | stays `in_progress`, eligible for the next run's stale-reclamation (>1 hour) |
| missing/revoked credential | `failed` | terminal — non-retriable without user action |
Concurrency safety across overlapping invocations is `SELECT ... FOR UPDATE SKIP LOCKED` inside `claim_content_flywheel_export_batch` — no application-level mutex exists or is needed.

**Durable media handling.** Zolop never persists a durable, permanent URL for exported media — only a short-lived (300s) signed URL, generated fresh per item per delivery attempt, never cached or reused across retries ("Option C": transport only). The downstream app is responsible for downloading and storing its own durable copy before acknowledging; its `zolop_imports.payload` schema requires that substitution to have already happened before a row is ever inserted (enforced by the ingestion route's own logic, not by any database constraint).

**Storage buckets:** `post-media` (private, 50MiB), `progress-media` (private, 50MiB), `recommendation-media` (private, 50MiB, also reused for poll media), `profile-media` (public, 8MiB, mime-restricted to jpeg/png/webp). No dedicated bucket exists for poll or offer media (offers carry no media at all).

---

## 10. Known technical debt

| Issue | Where recorded | Severity | Suggested future phase |
|---|---|---|---|
| **Shared bookmarking mechanism only tracks Home-feed item kinds.** `useFeed().toggleBookmark` (`apps/mobile/src/lib/feed-context.tsx`) looks the target item up in a global `items` list populated only from the Home feed (`HOME_FEED_KINDS = ['post', 'progress_update']`). `ListingCard`'s Save button (Opportunity/Help Request) calls this same function, but those two kinds are never fetched into that list — they only ever render via `useProfileFeed`'s or `useSearch`'s own separate, local item lists. Result: the Save button on an Opportunity/Help Request card silently no-ops on every screen it can actually appear on (profile, search). Predates Phase 14; discovered while building `OfferCard`, which was deliberately built self-contained (its own local optimistic state via `useLikeBookmark`/`useOfferHides` directly) specifically to avoid inheriting this bug. | Code comment in `feed-context.tsx` above `HOME_FEED_KINDS` (`KNOWN TECHNICAL DEBT`), cross-referenced from `offer-card.tsx`'s own comment. Also flagged as a standalone background task during this session. | **Medium** — a real, silently-broken user-facing action, but scoped to two content kinds that are not yet reachable from any primary discovery surface (see below). | Early Year 2, or whenever Opportunity/Help Request get a real discovery entry point — fix by making `ListingCard` self-contained the same way `OfferCard` is, not by reworking `feed-context.tsx`'s Home-scoped design. |
| **`get_opportunity_feed`'s non-Home arms are currently unreachable from any mobile client call site.** `opportunity`/`help_request`/`poll`/`offer` arms exist, are fully scored, and are verified live in this RPC — but the only client call site (`feed-context.tsx`, Home feed) hardcodes `p_kinds = HOME_FEED_KINDS = ['post', 'progress_update']`. These kinds are only ever seen via profile or search today, never via the ranked/scored discovery surface they were built for. | This document (§5) — not previously called out explicitly as debt, though the underlying fact (Phase 9's own `HOME_FEED_KINDS` scoping) has been documented since Phase 9. | **Low-Medium** — not a bug, a scope gap: the ranking work in Phases 13/14 has no live discovery consumer yet. | Whenever a "Discover" or broader-than-Home feed surface is built — that is the natural point to pass a wider `p_kinds` (or none) to `get_opportunity_feed`. |
| **One migration's phase attribution is ambiguous.** `20260723100000_fix_get_home_feed_comment_count.sql` sits chronologically between Phase 6 and Phase 7's own migrations but its content (a comment-count fix on `get_home_feed`) doesn't clearly belong to either. Not a functional issue — the fix itself is live and correct — just a gap in this document's own phase-grouping accuracy (see §4 of the final response below). | This document only. | **Cosmetic.** | N/A — documentation cleanup only, if anyone cares to trace it precisely against original task numbering. |

No other unresolved issues were identified during this summary's own live-schema audit (all 39 tables have RLS enabled; no function was found with an unexplained/uncommented `SECURITY DEFINER`; no orphaned grants to `anon`/`public`/`service_role` were found on the tables queried).

---

## 11. Year 2 extension points

**Areas intentionally designed for extension:**
- **New `feed_items.kind` values** — the union-of-arms pattern in `get_opportunity_feed`/`get_profile_feed`/`search_feed_items` is built to take a new arm per kind. Precedent: adding poll support touched all three RPCs in lockstep (`20260725130000`/`150000` and friends); Phase 14 initially missed two of the three for `offer` and had to backfill (§10 note, and the fix migrations `20260730180000`–`200000`) — **the lesson for Year 2: any new kind must get an arm in all three feed RPCs in the same batch of migrations, not just `get_opportunity_feed`.**
- **New `app_events` event types** — additive check-constraint migration + a `packages/shared` registry entry. No schema redesign needed, by design (Phase 12's own stated goal).
- **New feature flags** — one line in `FEATURE_FLAGS`, checked wherever needed. No other plumbing.
- **`get_weekly_review`'s `review jsonb` contract** — deliberately a single nested document specifically so new sections can be added without a signature change.
- **Offer archive/restore precedent (`set_offer_status`)** — the first "narrow, single-field, RPC-only mutation on an otherwise-immutable content kind" pattern in this schema. Any future kind that needs *some* limited post-creation mutability (without opening full editing) should follow this shape, not invent a new one.

**Areas that must not be changed casually:**
- **`is_blocked_pair()`** — wired into feed visibility, comment visibility, notification delivery, and suggested-accounts exclusion. A behavior change here has schema-wide blast radius; re-verify every one of those call sites, not just the one prompting the change.
- **`feed_items_is_visible_to()`** — the canonical visibility predicate. Community-post handling inside it (opt-out of discoverable/relevance tiers entirely) is a deliberate, non-obvious design choice — do not "simplify" it without re-reading Task 9.5's own reasoning first.
- **`get_weekly_review`'s `SECURITY DEFINER` scope** — carries an explicit, binding maintenance obligation in its own comment: every query added to this function must remain scoped to the `v_user_id` captured from `auth.uid()` at entry. This function must never become a general reporting endpoint.
- **`HOME_FEED_KINDS` in `feed-context.tsx`** — a deliberate Phase 9 product decision (Home = post + progress_update only, "the core-loop hypothesis"), not an oversight. Don't widen it without also fixing the bookmarking debt in §10 first, or a wider set of kinds will inherit the same silent-Save-failure bug.
- **`content_flywheel_credentials`/`content_flywheel_sync`'s zero-grant posture** — any future migration touching these tables must re-apply the full `revoke all ... from public, anon, authenticated, service_role` pattern; Supabase's default-privilege auto-grant to `service_role` (and sometimes `authenticated`) on new objects is a reconfirmed, real gotcha, not a one-time fluke.

**Migrations/RPCs a future developer should read in full before modifying:**
- `20260730150000_add_offer_arm_to_opportunity_feed.sql` and its two follow-up fixes (`180000`, `190000`, `200000`) — the clearest worked example in this schema of "add a kind to all three feed RPCs, get it wrong once, fix it forward" — read all four together, not just the first.
- `20260728120000_create_get_weekly_review_rpc.sql` + `20260728130000_fix_get_weekly_review_security_definer.sql` + `20260728140000_document_get_weekly_review_security_definer.sql` — the canonical example of *why* and *how* a read-only RPC ends up needing `SECURITY DEFINER`.
- `20260726160000_create_content_flywheel_export_rpcs.sql` — the entire claim/backfill/stale-reclamation logic in one function; do not extend the batch size or reclamation threshold without re-reading its own comment on why both are hardcoded constants, not parameters.
- `wire_blocking_into_visibility.sql` (Phase 0 foundation) — every call site `is_blocked_pair` was wired into; still the authoritative list.

---

## 12. Verification baseline

**Current test counts (mobile):** 55 test suites, 269 tests, all passing (`pnpm --filter @feedforward/mobile test`).

**Typecheck/lint status:** `pnpm typecheck` (web + mobile) — clean. `pnpm lint` (web + mobile) — clean. (`packages/shared`'s own isolated `tsc` has 4 pre-existing, unrelated `URL`/`URLSearchParams` errors from Phase 2's `profileLinkUrlSchema` — never part of this build's actual verification path, which has always been the root-level `pnpm typecheck`, not a per-package one.)

**Migration verification approach used throughout Year 1** (the standard future phases should follow):
1. Read the live function/table definition directly (`pg_get_functiondef`, or the inventory queries in this document) before writing a new migration — never assume from a prior migration file what the *current* live state is, since later migrations may have changed it.
2. Write fix-forward migrations only. Never edit an already-applied migration file. A bug found post-push gets a new `CREATE OR REPLACE FUNCTION` (or `DROP`/`CREATE` for a signature change).
3. Verify every migration against the live, linked project — never a local Docker instance (none is used in this project) — via a rollback-safe script: `BEGIN; CREATE TEMPORARY TABLE verify_log (...); GRANT ... TO authenticated, anon, service_role;` (table **and** its sequence — a repeated `permission denied for sequence` error was the lesson that the sequence grant is also required) `; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '<uuid>', true); <inserts into verify_log per check>; RESET ROLE; SELECT ... FROM verify_log; ROLLBACK;`.
4. Confirm the rollback actually left zero residual rows as a final step — don't just trust that `ROLLBACK` ran.
5. Run `pnpm typecheck` and `pnpm lint` at the **root** level (covers both apps) after any `packages/shared` or app change, and the mobile test suite for any hook/screen change.
6. For any new content kind: check all three feed RPCs (`get_opportunity_feed`, `get_profile_feed`, `search_feed_items`), not just the one being actively worked on — this was missed once (Phase 14 offers) and had to be fixed forward.

---

## Appendix A — Phase 1–14 migrations, grouped by phase

**Foundational build** (20260718–20260721, 57 migrations; predates the Year 1 14-phase roadmap — Phase 1 itself is a client-only consolidation with zero migrations of its own, listed for completeness as the substrate every later phase builds on):
`create_profiles`, `add_profile_locale_fields`, `add_legal_consent_tracking`, `create_goal_model`, `create_user_memory`, `create_consent_events`, `add_goal_onboarding_flag_to_profiles`, `create_follows`, `create_posts_and_media`, `create_likes_and_bookmarks`, `create_comments_and_reposts`, `create_post_counters_and_feed_rpc`, `create_post_media_storage_and_realtime`, `create_feed_items`, `create_opportunity_feed_rpc`, `revoke_public_function_execute`, `revoke_anon_default_privilege_grants`, `create_progress_updates`, `create_feed_item_engagement`, `create_progress_media_storage`, `create_progress_update_rpc`, `update_opportunity_feed_progress_updates`, `create_recommendations`, `create_recommendation_media_storage`, `create_recommendation_rpc`, `update_opportunity_feed_recommendations`, `revoke_public_execute_recommendation_progress_update`, `create_get_profile_feed`, `create_search_functions`, `create_post_rpc`, `create_notifications`, `fix_notifications_update_grant`, `retire_legacy_comments`, `unify_comment_count_in_feed_rpcs`, `create_comment_rpc_and_notification_trigger`, `fix_comment_creation_bypass`, `create_opportunities_and_help_requests`, `create_feed_listing_rpc`, `add_listings_to_feed_rpcs`, `create_ai_guidance_usage`, `create_blocks`, `create_reports`, `wire_blocking_into_visibility`, `fix_blocks_anon_select_grant`, `fix_reports_returning_select_grant`, `fix_is_blocked_pair_mutual_visibility`, `fix_create_report_returning_rls_conflict`, `fix_get_feed_item_comments_blocking_gap`, `create_progress_events`, `create_entertainment_engagement_baseline`, `create_core_loop_cohort_metrics_view`, `create_comment_acknowledgment`, `fix_feed_item_comments_update_grant_scope`, `restore_feed_item_comments_status_update`, `wire_acknowledgment_into_comment_read_path`, `emit_progress_event_on_acknowledgment`, `add_kind_filter_to_opportunity_feed`.

**Phase 2 — Core profile customisation** (5): `create_profile_media_storage`, `fix_profile_media_delete_requires_select`, `add_profile_banner_path`, `create_profile_links`, `add_profile_brand_logo_path`.

**Phase 3 — Video capture/upload/publishing** (2): `restructure_create_post_for_video`, `create_post_idempotent_retry`.

**Phase 4 — Dedicated full-screen video feed** (1): `create_get_video_feed`.

**Phase 5 — Goal/stage personalisation** (1): `create_get_current_direction`.

**Phase 6 — Deterministic personal action plans** (4): `create_action_plan_model`, `create_action_plan_generation`, `create_get_action_plan`, `emit_progress_event_on_action_plan_completion`.

**Phase 7 — Structured post purposes** (2, +1 ambiguous — see §10): `add_post_purpose_tag`, `surface_post_purpose_in_feed_rpcs` (`fix_get_home_feed_comment_count`, dated between these two, is a comment-count bugfix of unclear phase attribution).

**Phase 8 — Creator/Business profile modes** (2): `add_profiles_account_mode`, `expose_account_mode_publicly`.

**Phase 9 — Lightweight community foundation** (8): `create_communities`, `create_community_members`, `create_community_lifecycle_rpcs`, `add_feed_items_community_id`, `extend_feed_items_visibility_for_communities`, `fix_create_feed_item_comment_visibility_regression`, `add_community_mute`, `block_aware_community_members_visibility`.

**Phase 10 — Worldwide Idea Polls** (8): `create_polls`, `create_poll_responses`, `create_poll_media`, `add_poll_arm_to_feed_rpcs`, `create_poll_rpc`, `add_poll_closed_state`, `create_poll_analytics_rpc`, `create_respond_to_poll_rpc`.

**Phase 11 — Lightweight Content Flywheel integration** (13): `create_publishable_content_view`, `create_content_flywheel_sync`, `extend_consent_events_content_flywheel`, `create_content_flywheel_credentials`, `enable_content_flywheel_export_extensions`, `create_content_flywheel_credential_rpcs`, `create_content_flywheel_export_rpcs`, `schedule_content_flywheel_export`, `fix_claim_batch_variable_conflict`, `create_content_flywheel_ingestion_url_rpc`, `drop_content_flywheel_ingestion_url_rpc`, `unschedule_content_flywheel_export_cron`, `create_disconnect_content_flywheel_credential_rpc`.

**Phase 12 — Core analytics, weekly review** (5): `create_app_events`, `create_record_app_event_rpc`, `create_get_weekly_review_rpc`, `fix_get_weekly_review_security_definer`, `document_get_weekly_review_security_definer`.

**Phase 13 — Relevant people/post/idea/community discovery** (4): `extend_get_opportunity_feed_scoring`, `create_search_communities_rpc`, `create_get_suggested_accounts_rpc`, `document_ranking_model_relationship`.

**Phase 14 — Internally-listed offers** (11): `create_offers`, `create_offer_hides`, `extend_app_events_for_offers`, `extend_create_feed_listing_for_offers`, `create_set_offer_status_rpc`, `add_offer_arm_to_opportunity_feed`, `create_get_offer_analytics_rpc`, `fix_set_offer_status_security_definer`, `fix_offer_arm_missing_bookmarked`, `add_offer_arm_to_profile_feed`, `add_offer_arm_to_search_feed_items`.

**Total: 128 migrations.**

---

## Appendix B — Backend data flow

```mermaid
flowchart TB
    subgraph Clients
        Mobile[apps/mobile\nExpo / React Native]
        Web[apps/web\nprototype, Next.js]
    end

    subgraph Supabase["Supabase Postgres (single project)"]
        RPC[Named RPCs\nSECURITY INVOKER by default]
        DefRPC[Narrow SECURITY DEFINER RPCs\nnotifications / counters / offer status /\nweekly review / community membership]
        RLS[Row-Level Security\non every table]
        FeedItems[(feed_items\npolymorphic envelope)]
        Detail[(kind detail tables\nposts / polls / opportunities /\nhelp_requests / progress_updates /\nrecommendations / offers)]
        Engage[(likes / bookmarks / feed_item_bookmarks\ncomments / reposts / offer_hides)]
        Rel[(follows / blocks / community_members)]
        AppEvents[(app_events)]
        ProgressEvents[(progress_events)]
        CFTables[(content_flywheel_credentials\ncontent_flywheel_sync)]
        Vault[[Supabase Vault\nencryption key, cron secret,\nfunction URL secret]]
    end

    Cron["pg_cron (currently unscheduled)"] -->|pg_net POST, every 15 min if enabled| EdgeFn
    EdgeFn["content-flywheel-export\nEdge Function"] -->|service_role only| DefRPC
    DefRPC -->|claim / decrypt / record| CFTables
    EdgeFn -->|signed media URL, 300s TTL| Storage[(Storage buckets\npost-media / progress-media /\nrecommendation-media / profile-media)]
    EdgeFn -->|POST, Bearer = decrypted user token| CFWApp["content-flywheel-app\n(separate Next.js/Drizzle app)"]
    CFWApp -->|resolves caller via zolop_connections.token| CFWDB[(zolop_imports\nzolop_connections)]
    Vault -.->|fetched by name inside functions| DefRPC

    Mobile -->|supabase-js, JWT auth| RPC
    Mobile -->|direct .insert()/.delete()\nfor RLS-sufficient actions\n(like/bookmark/hide)| RLS
    Web --> RPC

    RPC --> RLS
    DefRPC -.->|bypasses RLS internally,\nre-implements scoping in-body| FeedItems
    RLS --> FeedItems
    RLS --> Engage
    RLS --> Rel
    FeedItems --> Detail

    RPC -->|record_app_event| AppEvents
    DefRPC -->|trigger-authored| ProgressEvents

    RPC -->|get_opportunity_feed / get_profile_feed /\nsearch_feed_items — UNION ALL per kind| Detail
```

---

## "Do not break these invariants"

1. **Every table has RLS enabled.** No exceptions. New tables must call/inherit `rls_auto_enable`'s coverage or be enabled explicitly in the same migration that creates them.
2. **A block, in either direction, overrides every other visibility rule — always checked first.** Never reorder a visibility predicate to check blocking after anything else.
3. **`SECURITY DEFINER` is justified per-function, in that function's own comment, every time.** Never add DEFINER "to make it work" without documenting *why* RLS/INVOKER was insufficient and what the function's own body does to re-scope access.
4. **A new `feed_items.kind` gets an arm in `get_opportunity_feed`, `get_profile_feed`, *and* `search_feed_items` in the same batch of work.** Phase 14 shipped with only one of three and had to backfill — don't repeat that.
5. **No client role is ever granted access to a new function/table by omission.** Supabase auto-grants `service_role` (and sometimes `authenticated`) by default on creation — every migration creating a function or table must explicitly `revoke all ... from public, anon, authenticated, service_role` before granting back only what's intended.
6. **Feature flags gate client/UI reachability only, never server-side computation.** A flag must never appear inside a `WHERE` clause, a `CHECK` constraint, or a scoring term in any RPC.
7. **Fix-forward only.** Never edit an already-applied migration file. A bug found after push gets a new migration.
8. **Content immutability is deliberate, not an oversight, for every kind except `offer`.** Don't add an edit path to `posts`/`polls`/`opportunities`/`help_requests`/`progress_updates`/`recommendations` without a fresh architectural review — soft-delete via `feed_items.status` is the existing retraction mechanism, not editing.
9. **`content_flywheel_credentials` and `content_flywheel_sync` must never gain a direct grant for any client-facing role.** Every access path is a named, narrow, audited `SECURITY DEFINER` function.
10. **The Content Flywheel cron schedule stays off until its own 7-item readiness checklist (`supabase/scripts/enable_content_flywheel_export_cron.sql`) is genuinely satisfied.** Do not re-enable it as a side effect of unrelated work.
