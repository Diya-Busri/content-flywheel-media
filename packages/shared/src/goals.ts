/**
 * Goal, obstacle and intent definitions are product configuration, not
 * database entities — there is no runtime management, localisation, A/B
 * testing or admin-editing need yet, so they live here as shared code
 * constants (mirroring how countries.ts is a static, code-owned list) and
 * are validated against by slug, not looked up via a DB foreign key.
 *
 * If a real need for runtime editing appears later, promote these to
 * tables at that point — don't build the management layer ahead of it.
 */

export type GoalCategory =
  | "hobby"
  | "content"
  | "freelance"
  | "business"
  | "career"
  | "skill"
  | "wellbeing"
  | "relationship";

/**
 * Human-readable labels for GoalCategory, in the same {slug,label}
 * constant-array shape as GOAL_TYPES/OBSTACLE_TAGS below — bound directly
 * by a ChipSelect wherever a feature needs the caller to pick a category
 * directly (e.g. Recommendation's composer) rather than a specific goal
 * type. GoalCategory is a closed union, so this list can't drift out of
 * sync with it silently — a missing/extra entry is a type error.
 */
export const GOAL_CATEGORIES: readonly { slug: GoalCategory; label: string }[] = [
  { slug: "business", label: "Business" },
  { slug: "career", label: "Career" },
  { slug: "content", label: "Content" },
  { slug: "freelance", label: "Freelance" },
  { slug: "hobby", label: "Hobby" },
  { slug: "relationship", label: "Relationship" },
  { slug: "skill", label: "Skill" },
  { slug: "wellbeing", label: "Wellbeing" },
] as const;

/**
 * Same 8 slugs as GOAL_CATEGORIES, as a literal tuple rather than an array
 * of labeled objects — the shape z.enum() needs (mirrors GOAL_STAGES'
 * own tuple-first style). Kept as a second export rather than deriving
 * GOAL_CATEGORIES' slugs at runtime, so this stays a compile-time literal
 * tuple, not a widened string[].
 */
export const GOAL_CATEGORY_SLUGS = [
  "hobby",
  "content",
  "freelance",
  "business",
  "career",
  "skill",
  "wellbeing",
  "relationship",
] as const;

export interface GoalTypeDefinition {
  slug: string;
  label: string;
  category: GoalCategory;
  /**
   * Marks goal types that touch sensitive personal information (health,
   * fitness, finance, legal) and must receive the extra safeguards
   * described in the product architecture once recommendations exist.
   * Freeform custom goals can't be classified this way — that's a known
   * limitation, not something to solve with inference here.
   */
  isSensitive: boolean;
}

export const GOAL_TYPES: readonly GoalTypeDefinition[] = [
  { slug: "enjoy_and_share_content", label: "Enjoy and share content", category: "hobby", isSensitive: false },
  {
    slug: "get_first_freelance_client",
    label: "Get my first freelance client",
    category: "freelance",
    isSensitive: false,
  },
  { slug: "grow_audience", label: "Grow my audience", category: "content", isSensitive: false },
  { slug: "launch_digital_product", label: "Launch a digital product", category: "business", isSensitive: false },
  { slug: "open_a_coffee_shop", label: "Open a coffee shop", category: "business", isSensitive: false },
  { slug: "start_a_clothing_brand", label: "Start a clothing brand", category: "business", isSensitive: false },
  { slug: "find_a_job", label: "Find a job", category: "career", isSensitive: false },
  {
    slug: "become_a_content_creator",
    label: "Become a content creator",
    category: "content",
    isSensitive: false,
  },
  { slug: "build_a_saas", label: "Build a SaaS business", category: "business", isSensitive: false },
  {
    slug: "improve_fitness_or_wellbeing",
    label: "Improve my fitness or wellbeing",
    category: "wellbeing",
    isSensitive: true,
  },
  { slug: "learn_a_new_skill", label: "Learn a new skill", category: "skill", isSensitive: false },
  { slug: "find_a_collaborator", label: "Find a collaborator", category: "relationship", isSensitive: false },
  { slug: "hire_someone", label: "Hire someone", category: "business", isSensitive: false },
  { slug: "increase_sales", label: "Increase sales", category: "business", isSensitive: false },
  {
    slug: "turn_audience_into_business",
    label: "Turn my audience into a business",
    category: "business",
    isSensitive: false,
  },
] as const;

export interface ObstacleTagDefinition {
  slug: string;
  label: string;
}

export const OBSTACLE_TAGS: readonly ObstacleTagDefinition[] = [
  { slug: "funding", label: "Funding" },
  { slug: "time", label: "Time" },
  { slug: "skills_gap", label: "A skills gap" },
  { slug: "audience_size", label: "Audience size" },
  { slug: "clarity_or_direction", label: "Clarity or direction" },
  { slug: "confidence", label: "Confidence" },
  { slug: "technical_know_how", label: "Technical know-how" },
  { slug: "motivation", label: "Motivation" },
  { slug: "finding_customers", label: "Finding customers" },
  { slug: "finding_collaborators", label: "Finding collaborators" },
] as const;

export interface IntentTypeDefinition {
  slug: string;
  label: string;
}

export const INTENT_TYPES: readonly IntentTypeDefinition[] = [
  { slug: "need_an_idea", label: "I need an idea" },
  { slug: "need_first_client", label: "I need my first client" },
  { slug: "need_more_customers", label: "I need more customers" },
  { slug: "need_feedback", label: "I need feedback" },
  { slug: "need_a_collaborator", label: "I need someone to work with" },
  { slug: "need_to_hire", label: "I need to hire someone" },
  { slug: "need_funding", label: "I need funding" },
  { slug: "need_guidance", label: "I need guidance" },
  { slug: "need_motivation", label: "I need motivation" },
  { slug: "need_to_learn_something", label: "I need to learn something" },
  { slug: "need_help_with_next_step", label: "I need help completing my next step" },
] as const;

export function isKnownGoalTypeSlug(slug: string): boolean {
  return GOAL_TYPES.some((goalType) => goalType.slug === slug);
}

export function getGoalType(slug: string): GoalTypeDefinition | null {
  return GOAL_TYPES.find((goalType) => goalType.slug === slug) ?? null;
}

export function isSensitiveGoalTypeSlug(slug: string): boolean {
  return getGoalType(slug)?.isSensitive ?? false;
}

export function isKnownObstacleTagSlug(slug: string): boolean {
  return OBSTACLE_TAGS.some((tag) => tag.slug === slug);
}

export function isKnownIntentTypeSlug(slug: string): boolean {
  return INTENT_TYPES.some((intent) => intent.slug === slug);
}

export const GOAL_STATUSES = ["active", "paused", "achieved", "abandoned"] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

export const GOAL_STAGES = ["exploring", "planning", "building", "launched", "growing"] as const;
export type GoalStage = (typeof GOAL_STAGES)[number];

/** The logical next stage after `current`, or null once already at the
 * last one ("growing" has no further stage to progress into). Used to
 * default a stage-transition picker to the sensible choice rather than
 * making the user pick from the full list every time. */
export function nextGoalStage(current: GoalStage): GoalStage | null {
  const index = GOAL_STAGES.indexOf(current);
  return index >= 0 && index < GOAL_STAGES.length - 1 ? GOAL_STAGES[index + 1] : null;
}

export const BUDGET_RANGES = [
  { slug: "not_sure_yet", label: "Not sure yet" },
  { slug: "under_500", label: "Under $500" },
  { slug: "500_to_2000", label: "$500 – $2,000" },
  { slug: "2000_to_10000", label: "$2,000 – $10,000" },
  { slug: "10000_plus", label: "$10,000+" },
] as const;

export function isKnownBudgetRangeSlug(slug: string): boolean {
  return BUDGET_RANGES.some((range) => range.slug === slug);
}

export const OBSTACLE_STATUSES = ["open", "resolved"] as const;
export type ObstacleStatus = (typeof OBSTACLE_STATUSES)[number];

export const MEMORY_SOURCES = ["explicit", "system_suggested"] as const;
export type MemorySource = (typeof MEMORY_SOURCES)[number];

export const MEMORY_CATEGORIES = [
  "skill",
  "interest",
  "experience",
  "offering",
  "audience",
  "budget_range",
  "availability",
  "location_preference",
  "collaboration_preference",
  "other",
] as const;
export type MemoryCategory = (typeof MEMORY_CATEGORIES)[number];

/**
 * Categories that hold a single value per user (the memory row's `key`
 * always equals the category name). All other categories are multi-value —
 * `key` is the specific item (e.g. a skill name).
 */
export const SCALAR_MEMORY_CATEGORIES: readonly MemoryCategory[] = [
  "budget_range",
  "availability",
  "location_preference",
  "collaboration_preference",
] as const;
