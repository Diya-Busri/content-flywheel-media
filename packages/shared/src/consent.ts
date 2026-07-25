/**
 * Version constants for optional, non-legal consents recorded in
 * consent_events. Same role as LEGAL_VERSIONS plays for legal_consent_events
 * — bump the relevant version here when the consent's underlying
 * explanation text changes; existing consent_events rows are never
 * rewritten to match, they stay exactly as granted.
 */
export const CONSENT_VERSIONS = {
  contentAnalysis: "1.0",
  contentFlywheel: "1.0",
} as const;

export const CONSENT_TYPES = ["content_analysis", "content_flywheel"] as const;
export type ConsentType = (typeof CONSENT_TYPES)[number];
