export type LegalDocumentSlug =
  | 'terms-of-service'
  | 'privacy-policy'
  | 'community-guidelines'
  | 'cookie-policy'
  | 'copyright-policy'
  | 'safety-centre'
  | 'accessibility-statement';

export interface LegalDocumentSection {
  heading: string;
  body: string;
}

export interface LegalDocument {
  slug: LegalDocumentSlug;
  title: string;
  /** 'planned' documents have no real content yet — only a registry entry
   * reserving their place in the architecture. */
  status: 'draft' | 'planned';
  /** null for 'planned' documents. */
  version: string | null;
  /** ISO date. null for 'planned' documents. */
  lastUpdated: string | null;
  sections: LegalDocumentSection[];
}
