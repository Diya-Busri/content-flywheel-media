/**
 * Guidance categories for the Ask for Guidance feature (Phase 7) — six
 * fixed categories, matching the beta's approved scope. One reusable
 * system prompt (see supabase/functions/ai-guidance) branches on category
 * as structured context, not six separate prompts — this list is the
 * single source of truth for those category slugs/labels, shared by the
 * client's category picker. The edge function duplicates the slug list for
 * its own server-side validation (Deno functions don't import this
 * workspace package — see that function's own comment), the same
 * always-re-validate-server-side posture every RPC in this codebase
 * already follows.
 */

export interface GuidanceCategoryDefinition {
  slug: string;
  label: string;
  description: string;
}

export const GUIDANCE_CATEGORIES: readonly GuidanceCategoryDefinition[] = [
  {
    slug: "goals",
    label: "Your goals",
    description: "Get perspective on your current goal and what to focus on next.",
  },
  {
    slug: "what_to_post",
    label: "What to post",
    description: "Ideas for what to share next.",
  },
  {
    slug: "progress",
    label: "Making progress",
    description: "Advice on moving forward from where you are.",
  },
  {
    slug: "opportunities",
    label: "Finding opportunities",
    description: "How to find or evaluate opportunities.",
  },
  {
    slug: "help",
    label: "Asking for help",
    description: "How to ask for the help you need.",
  },
  {
    slug: "using_platform",
    label: "Using Zolop",
    description: "How to get the most out of the app.",
  },
] as const;

export const GUIDANCE_CATEGORY_SLUGS = [
  "goals",
  "what_to_post",
  "progress",
  "opportunities",
  "help",
  "using_platform",
] as const;
export type GuidanceCategory = (typeof GUIDANCE_CATEGORY_SLUGS)[number];

export function isKnownGuidanceCategory(slug: string): slug is GuidanceCategory {
  return (GUIDANCE_CATEGORY_SLUGS as readonly string[]).includes(slug);
}
