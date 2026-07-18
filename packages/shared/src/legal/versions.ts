/**
 * Single source of truth for legal document versions. The rendered
 * document (registry.ts), the sign-up form submission, and the stored
 * legal_consent_events row must all read from these same constants —
 * never hardcode a version string anywhere else.
 *
 * Bump a version here when its document's content changes. Existing
 * legal_consent_events rows are never updated to match; they stay exactly
 * as accepted, which is the point of an immutable acceptance record.
 */
export const LEGAL_VERSIONS = {
  terms: '0.1.0',
  privacy: '0.1.0',
  communityGuidelines: '0.1.0',
} as const;
