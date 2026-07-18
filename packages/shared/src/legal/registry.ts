import { ACCESSIBILITY_STATEMENT } from './accessibility-statement';
import { COMMUNITY_GUIDELINES } from './community-guidelines';
import { COOKIE_POLICY } from './cookie-policy';
import { COPYRIGHT_POLICY } from './copyright-policy';
import { PRIVACY_POLICY } from './privacy-policy';
import { SAFETY_CENTRE } from './safety-centre';
import { TERMS_OF_SERVICE } from './terms-of-service';
import type { LegalDocument, LegalDocumentSlug } from './types';

/** Every document reachable by slug — the three active ones plus
 * placeholders for documents not built yet. Mobile, web, and any future
 * client render from this single registry, so there is exactly one
 * definition of each document's content. */
export const LEGAL_DOCUMENTS: Record<LegalDocumentSlug, LegalDocument> = {
  'terms-of-service': TERMS_OF_SERVICE,
  'privacy-policy': PRIVACY_POLICY,
  'community-guidelines': COMMUNITY_GUIDELINES,
  'cookie-policy': COOKIE_POLICY,
  'copyright-policy': COPYRIGHT_POLICY,
  'safety-centre': SAFETY_CENTRE,
  'accessibility-statement': ACCESSIBILITY_STATEMENT,
};

export function getLegalDocument(slug: string): LegalDocument | null {
  return slug in LEGAL_DOCUMENTS ? LEGAL_DOCUMENTS[slug as LegalDocumentSlug] : null;
}
