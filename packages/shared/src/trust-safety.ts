/**
 * Reporting configuration (Phase 8) — reporting is deliberately independent
 * of blocking: submitting a report only ever creates a report row (see
 * create_report's own migration comment). Blocking is the only mechanism
 * that changes what a user sees; this file has no block-related exports.
 */

export const REPORT_KINDS = ["user", "feed_item", "comment"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

export interface ReportReasonDefinition {
  slug: string;
  label: string;
}

export const REPORT_REASONS: readonly ReportReasonDefinition[] = [
  { slug: "spam", label: "Spam" },
  { slug: "harassment", label: "Harassment or bullying" },
  { slug: "hate_speech", label: "Hate speech or discrimination" },
  { slug: "sexual_content", label: "Sexual content" },
  { slug: "violence", label: "Violence or threats" },
  { slug: "misinformation", label: "Misinformation" },
  { slug: "other", label: "Something else" },
] as const;

export const REPORT_REASON_SLUGS = [
  "spam",
  "harassment",
  "hate_speech",
  "sexual_content",
  "violence",
  "misinformation",
  "other",
] as const;
export type ReportReason = (typeof REPORT_REASON_SLUGS)[number];
