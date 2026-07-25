/**
 * Deterministic personal action plans (Phase 6).
 *
 * ACTION_PLAN_TEMPLATES below mirrors the SQL function
 * action_plan_template_for_stage (Task 6.2's migration) exactly — same
 * stages, same order, same step_slug/title values. Keep both in sync by
 * hand; there is no single source of truth shared between SQL and
 * TypeScript for this content, the same posture goal_type_category /
 * GOAL_TYPES already have. Bump ACTION_PLAN_TEMPLATE_VERSION and the SQL
 * function's own c_template_version constant together whenever this
 * content changes — action_plans.template_version is what lets future
 * code detect a plan generated under an older template even when
 * generated_for_stage still matches the goal's current stage.
 *
 * This catalogue is not consumed by any RPC directly — the SQL function
 * is the one actually used by generate_action_plan. This TypeScript copy
 * exists for client-side display use (Task 6.3), matching how
 * packages/shared/src/goals.ts's GOAL_TYPES etc. are read by the client
 * without being a DB foreign key.
 */

import type { GoalStage } from "./goals";

export const ACTION_PLAN_STATUSES = ["active", "archived"] as const;
export type ActionPlanStatus = (typeof ACTION_PLAN_STATUSES)[number];

export const ACTION_PLAN_TEMPLATE_VERSION = 1;

export interface ActionPlanTemplateStep {
  position: number;
  step_slug: string;
  title: string;
  description: string | null;
}

export const ACTION_PLAN_TEMPLATES: Readonly<Record<GoalStage, readonly ActionPlanTemplateStep[]>> = {
  exploring: [
    { position: 1, step_slug: "exploring_success_sentence", title: "Write down what success looks like in one sentence", description: null },
    { position: 2, step_slug: "exploring_find_examples", title: "List 3 people who've done something similar", description: null },
    { position: 3, step_slug: "exploring_research", title: "Spend 30 minutes researching your options", description: null },
  ],
  planning: [
    { position: 1, step_slug: "planning_define_mvp", title: "Define your MVP scope", description: null },
    { position: 2, step_slug: "planning_set_milestone_date", title: "Set a target date for your first milestone", description: null },
    { position: 3, step_slug: "planning_list_resources", title: "List the resources you'll need", description: null },
  ],
  building: [
    { position: 1, step_slug: "building_break_down_week", title: "Break your next milestone into this week's tasks", description: null },
    { position: 2, step_slug: "building_riskiest_assumption", title: "Identify your single riskiest assumption", description: null },
    { position: 3, step_slug: "building_share_progress", title: "Share your progress with someone", description: null },
  ],
  launched: [
    { position: 1, step_slug: "launched_get_feedback", title: "Get feedback from your first users", description: null },
    { position: 2, step_slug: "launched_track_metric", title: "Track one key metric daily", description: null },
    { position: 3, step_slug: "launched_fix_friction", title: "Fix your biggest friction point", description: null },
  ],
  growing: [
    { position: 1, step_slug: "growing_double_down", title: "Identify what's working and do more of it", description: null },
    { position: 2, step_slug: "growing_next_stage_goal", title: "Set a goal for the next stage", description: null },
    { position: 3, step_slug: "growing_remove_bottleneck", title: "Find one way to remove yourself from a bottleneck", description: null },
  ],
} as const;
