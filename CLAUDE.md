# Feed Forward monorepo

pnpm workspace with two apps and one shared package:

- `apps/web` — Next.js prototype/marketing site. Has its own `AGENTS.md` with
  Next.js-version-specific instructions — read it before editing anything
  under `apps/web`.
- `apps/mobile` — Expo (React Native + Expo Router) app. This is the primary
  consumer product surface going forward. Do not port `apps/web`'s React
  components directly; it's a DOM/Tailwind implementation and does not run
  in React Native.
- `packages/shared` — shared domain types and validation schemas consumed by
  both apps.

Root scripts: `pnpm web`, `pnpm mobile`, `pnpm lint`, `pnpm typecheck`.
