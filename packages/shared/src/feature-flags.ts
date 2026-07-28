/**
 * Year 1 feature flags — the single source of truth for which
 * in-development features are switched on, following this codebase's
 * static, code-owned domain-config convention (see goals.ts/
 * ai-guidance.ts/trust-safety.ts/consent.ts) rather than a database table
 * or a remote/third-party config service. Every flag defaults to false;
 * flipping one to true here is the only step needed to turn a feature on
 * for everyone. Adding a new flag is a single line in FEATURE_FLAGS below
 * plus wherever it's checked — nothing else needs to change. Promote to a
 * DB-backed table only if a genuine need for per-user or runtime-editable
 * flags appears later (see the Year 1 architecture audit, §5/§8).
 */

export const FEATURE_FLAGS = {
  // Task 2.2 — gates the avatar/banner upload/replace/remove UI
  // (edit-profile.tsx), profile-links add/remove/reorder UI, and
  // avatar/banner/links rendering on the own-profile and public-profile
  // screens. Enabled: avatar_path/banner_path/profile_links are now live
  // end-to-end (Tasks 2.1–2.4). Brand logo (Task 2.5, brand_logo_path)
  // remains schema-only and is not gated by this flag — no UI reads or
  // writes it.
  profile_customisation_v1: true,
  // Task 3.2 — gates the record/select-video entry point: the Create
  // hub's Post-row description text, and the record/select-video controls
  // inside create/post.tsx. Enabled: video record/select, preview, caption,
  // and publish (with stage-based upload progress) are now live end-to-end,
  // publishing into the existing feed. The dedicated video feed
  // (video_feed_v1) remains a separate feature and stays off.
  video_posts_v1: true,
  // Task 4.3 — gates the dedicated full-screen video feed route itself
  // (app/video-feed.tsx) and its entry point from Discover (discover.tsx).
  // Enabled: the immersive VideoFeedScreen is now live and reachable — the
  // Discover screen links to it, the route renders instead of redirecting,
  // and get_video_feed drives vertical playback with likes/comments/share.
  // home_feed_modes_v1 (making the immersive feed a Home mode) remains a
  // separate feature and stays off.
  video_feed_v1: true,
  // Coexistence Home (Slice 1) — gates making Home the single owning screen
  // with a Discover/Following mode switcher (the immersive feed = Discover
  // mode, the card feed = Following mode). Off by default: with this false,
  // Home renders the card FeedScreen exactly as before.
  home_feed_modes_v1: false,
  // Task 5.2 — gates the "current direction" card at the top of the Home
  // feed (feed-screen.tsx). Off by default: with this false, Home is
  // unchanged from before Task 5.2 — useCurrentDirection never even
  // issues its RPC call (gated internally by this same flag), and the
  // card is never rendered.
  goal_personalisation_v1: false,
  // Task 6.3 — gates the action-plan section on goal-details.tsx (the
  // checklist, generate/regenerate controls, and staleness banner). Off by
  // default: with this false, goal-details.tsx is unchanged from before
  // Task 6.3 — useActionPlan is never called, and get_action_plan is never
  // requested.
  action_plans_v1: false,
  // Task 7.3 — gates the PurposeBadge shown on FeedCard/ProgressUpdateCard
  // when a post or progress update has a structured purpose set. Checked
  // once, inside PurposeBadge itself, not duplicated at each card's call
  // site. Off by default: with this false, feed rendering is unchanged
  // from before Task 7.3 — the badge never renders, regardless of any
  // row's purpose value.
  post_purposes_v1: false,
  // Task 8.4 — gates mode selection only: the edit-profile mode selector,
  // and therefore the ability to change account_mode at all. Does NOT
  // gate AccountModeBadge rendering or public-profile logo activation —
  // those are driven entirely by the persisted account_mode/
  // brand_logo_path values, so a profile that already has a non-personal
  // mode is represented truthfully regardless of this flag. Off by
  // default: with this false, every profile stays 'personal' (Task 8.1's
  // default) forever, since there is no other way to change it.
  creator_business_modes_v1: false,
  // Task 9.8 — gates every new community UI entry point: the "My
  // Communities" row in account-settings.tsx, and the my-communities/
  // create-community/community/[id] routes themselves (each redirects
  // back if reached directly while this is false, the same guard
  // video-feed.tsx already uses for video_feed_v1). Also gates the
  // "Posting to <community>" context indicator in create/post.tsx. Off by
  // default: with this false the app is unchanged from before Task 9.8 —
  // none of the four RPCs this UI calls (create_community/join_community/
  // leave_community/set_community_mute) are ever reachable from the
  // client, regardless of route.
  communities_v1: false,
  // Task 10.9 — gates poll creation reachability: the Poll row in the
  // Create hub, and the create/poll.tsx composer route itself (redirects
  // back if reached directly while this is false, the same guard
  // Task 9.8's community routes use for communities_v1). Off by default:
  // with this false, create_poll is never reachable from the client, so
  // no poll ever exists for the feed to render — PollCard itself,
  // feed-item-card.tsx's dispatch, and respond_to_poll/close_poll/
  // get_poll_analytics are not separately gated, matching how an already-
  // existing post's community_id isn't hidden by communities_v1 either;
  // this flag governs whether new poll content can come into being, not
  // whether existing content displays.
  idea_polls_v1: false,
  // Task 11.4 — gates the Content Flywheel connection entry point: the
  // row in account-settings.tsx and the content-flywheel-connection
  // route itself (redirects back if reached directly while this is
  // false, the same guard video-feed.tsx/my-communities use for their
  // own flags). Off by default: with this false, neither the consent
  // toggle nor the credential store/disconnect RPCs (Task 11.3/11.4) are
  // ever reachable from the client, regardless of route.
  content_flywheel_v1: false,
  // Phase 12 — gates the weekly-review screen and its own event
  // recording (record_app_event calls from that screen). Off by default:
  // with this false, nothing new from Phase 12 is reachable — app_events
  // and get_weekly_review exist but nothing calls them. Long-term
  // navigation placement to this screen is a separate, still-undecided
  // question (Phase 12's own architecture review) and is not gated by
  // this flag alone — whatever entry point is added later will check it
  // too, the same way every other flag-gated entry point in this file
  // works.
  weekly_review_v1: false,
  // Phase 13 — gates client/UI behaviour only: whether the search screen
  // requests and renders community results (search_communities), and
  // whether feed-context.tsx calls the new relevance-scored get_suggested_
  // accounts RPC instead of its existing unpersonalized query. Off by
  // default: with this false, search and suggested accounts behave
  // exactly as before this phase. get_opportunity_feed's scoring
  // extension and search_feed_items' existing poll results are both
  // server-side and unconditional — this flag was never meant to gate
  // them, and doesn't; it only gates what the client asks for and shows.
  discovery_v2: false,
  // Phase 14 — gates client/UI behaviour only: offer creation
  // reachability (the Offer row in the Create hub / listing composer),
  // OfferCard rendering in the feed and on profiles, the archive/restore
  // control, and the per-offer analytics screen. Off by default: with
  // this false, create_feed_listing's offer branch, set_offer_status,
  // and get_offer_analytics are never reachable from the client,
  // regardless of route. get_opportunity_feed's and get_profile_feed's
  // offer arms are server-side and unconditional — this flag was never
  // meant to gate them, and doesn't; it only gates what the client asks
  // for, creates, and shows.
  offers_v1: false,
} as const satisfies Record<string, boolean>;

export type FeatureFlag = keyof typeof FEATURE_FLAGS;

export function isFeatureEnabled(flag: FeatureFlag): boolean {
  return FEATURE_FLAGS[flag];
}
