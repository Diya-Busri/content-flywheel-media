import { Linking } from 'react-native';

/** Content Flywheel's public site — the funnel destination for the goal nudge. */
export const CONTENT_FLYWHEEL_URL = 'https://contentflywheel.co.uk';

/**
 * Focus goals Content Flywheel genuinely helps with (content + digital
 * products). The nudge is gated strictly on these, so it reads as a relevant
 * resource for the right people rather than an ad for everyone — a user whose
 * goal is "Improve my fitness" never sees it.
 */
const CONTENT_FLYWHEEL_GOAL_SLUGS = new Set([
  'launch_digital_product',
  'grow_audience',
  'become_a_content_creator',
  'turn_audience_into_business',
  'build_a_saas',
]);

export function isContentFlywheelGoal(goalTypeSlug: string | null | undefined): boolean {
  return goalTypeSlug != null && CONTENT_FLYWHEEL_GOAL_SLUGS.has(goalTypeSlug);
}

/** Opens the Content Flywheel site; a failed open is silently ignored (a dead
 * link isn't worth interrupting the user over). */
export function openContentFlywheel(): void {
  Linking.openURL(CONTENT_FLYWHEEL_URL).catch(() => {});
}
