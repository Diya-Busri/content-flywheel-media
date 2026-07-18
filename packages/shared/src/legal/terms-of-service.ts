import { LEGAL_VERSIONS } from './versions';
import type { LegalDocument } from './types';

/**
 * DRAFT — requires legal review before public launch. This is original
 * placeholder content written for Feed Forward's implementation-ready
 * consent foundation. It is not a finished or lawyer-approved legal
 * document, and bracketed placeholders mark anything that needs
 * jurisdiction-specific legal input before this can be relied on.
 */
export const TERMS_OF_SERVICE: LegalDocument = {
  slug: 'terms-of-service',
  title: 'Terms of Service',
  status: 'draft',
  version: LEGAL_VERSIONS.terms,
  lastUpdated: '2026-07-18',
  sections: [
    {
      heading: 'Account eligibility and minimum age',
      body: 'To create an account on Feed Forward you must be at least 13 years old, or the minimum age required in your country to consent to use of an online service, whichever is higher. [Placeholder: the legally correct minimum age varies by jurisdiction — for example under child-specific privacy laws such as COPPA in the United States, or digital consent ages derived from GDPR in the European Economic Area — and requires confirmation by qualified legal counsel before public launch; it is not the same in every country.] By creating an account, you confirm that the date of birth you provide is accurate.',
    },
    {
      heading: 'Account responsibilities',
      body: 'You are responsible for maintaining the confidentiality of your account credentials and for all activity that occurs under your account. You must provide accurate registration information and keep it up to date. You may not share your account, transfer it to another person, or allow anyone else to access Feed Forward using your credentials.',
    },
    {
      heading: 'Acceptable use',
      body: 'You agree to use Feed Forward only for lawful purposes and in line with our Community Guidelines. You must not attempt to interfere with the operation of Feed Forward, circumvent security measures, scrape or harvest data without permission, or use Feed Forward to violate the rights of others.',
    },
    {
      heading: 'User-generated content',
      body: 'You retain ownership of the content you create and share on Feed Forward ("User Content"). You are solely responsible for the User Content you post and for ensuring you have the necessary rights to share it.',
    },
    {
      heading: 'Content ownership and platform licence',
      body: 'By posting User Content, you grant Feed Forward a non-exclusive, worldwide, royalty-free licence to host, store, reproduce, adapt, publish, and display that content solely for the purpose of operating, promoting, and improving Feed Forward. This licence ends when you delete the content or your account, except where content has already been shared by other users or must be retained for legal, safety, or backup purposes.',
    },
    {
      heading: 'Suspension and termination',
      body: 'We may suspend or terminate your account if you violate these Terms, our Community Guidelines, or applicable law, or if we reasonably believe your account poses a risk to Feed Forward or its users. You may delete your account at any time from Account Settings. [Placeholder: specific notice periods and appeal timelines for platform-initiated suspension require legal and product confirmation.]',
    },
    {
      heading: 'Reporting and enforcement',
      body: 'We provide in-app tools to report content or accounts that violate these Terms or our Community Guidelines. We may review reports, remove content, restrict features, or suspend accounts at our discretion. [Placeholder: the full enforcement escalation process is under development and will be finalised with trust & safety and legal review before public launch.]',
    },
    {
      heading: 'Disclaimers and limitation of liability',
      body: 'Feed Forward is provided "as is" and "as available" by Content Flywheel, without warranties of any kind, express or implied. [Placeholder: jurisdiction-specific disclaimer and limitation-of-liability language must be drafted by qualified legal counsel — enforceability of generic limitation language varies significantly by country and cannot be finalised here.]',
    },
    {
      heading: 'Governing law',
      body: '[Placeholder: the governing law and jurisdiction for disputes arising from these Terms will be confirmed by legal counsel before public launch.]',
    },
    {
      heading: 'Contact information',
      body: 'Feed Forward is developed and operated by Content Flywheel. General information is available at feedforward.app. [Placeholder: our registered legal entity name, registered office address, and a dedicated contact email will be confirmed before public launch.]',
    },
  ],
};
