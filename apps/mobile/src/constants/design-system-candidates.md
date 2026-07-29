# Design System Candidates

A registry for the surface-driven design-system work (Phase 0.x). Visual rules
are **extracted** from real surface refinements, **validated** as they recur,
and only then **generalized** into the shared system (`theme.ts` tokens,
primitives, or documented styling patterns).

**Governance:** a rule is a *Local candidate* until it has been **independently
validated on at least one additional surface**. Only then may it be promoted to
a *Shared rule* (e.g. a named token in `theme.ts`). Do not abstract from a
single surface.

Each entry tracks only: **Rule**, **Description**, **Validation history**,
**Promotion status**, **Promotion rationale**. It does **not** list every
adopter — Git already records adoption through each surface commit. Once a rule
is a Shared rule, future surfaces simply consume it and do **not** update this
registry unless the rule itself changes.

Status values: `Local candidate` · `Shared rule`

---

## DSC-1 — Single screen-edge inset

- **Description:** All left/right **edge-aligned** content on a surface — search
  bars, section labels, list rows, cards, banners — shares **one** horizontal
  inset of **16** (`Spacing.three`), aligned to the feed card's edge
  (`FeedCardInset = 16`, coordinated with feed-media width) and to the web
  reference's `px-4` container. Excludes inner paddings, centered content, and
  vertical rhythm.
- **Validation history:** Discover (Phase 0.1) — search bar, Watch Videos card,
  section labels, Suggested Accounts / People rows (`PersonResultRow`), offline
  banner, and category/limit notes all aligned to 16, matching the Browse /
  Content feed cards that already sat at 16. Notifications (Phase 0.2) — the
  screen header aligned to 16, matching the notification rows.
- **Promotion status:** **Shared rule** — `ScreenInset` in `theme.ts` (replaced
  the Discover-scoped `SCREEN_INSET` constant; value unchanged at 16, a pure
  refactor).
- **Promotion rationale:** removes the two-left-edges misalignment (chrome sat
  at 24, cards at 16, so cards stuck out 8px wider), giving a single clean
  vertical edge and calmer rhythm, and matching the feed-card edge used across
  the app and the web reference. Promoted once independently validated on two
  surfaces (Discover 0.1, Notifications 0.2).

---

## Observed, not yet extracted

Patterns present on refined surfaces but **not** changed/validated this slice —
recorded so later phases can decide whether to extract them, not as candidates:

- **Section-label styling** — uppercase + `letterSpacing: 0.5`,
  `smallBold`/`textSecondary` (Discover's "SUGGESTED ACCOUNTS" / "BROWSE"). A
  likely future candidate once a second surface uses the same treatment.
