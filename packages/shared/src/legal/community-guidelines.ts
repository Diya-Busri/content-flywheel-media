import { LEGAL_VERSIONS } from './versions';
import type { LegalDocument } from './types';

/**
 * DRAFT — requires legal review before public launch. This is original
 * placeholder content written for Feed Forward's implementation-ready
 * consent foundation. It is not a finished or lawyer-approved legal
 * document, and bracketed placeholders mark anything that needs legal or
 * trust & safety input before this can be relied on.
 */
export const COMMUNITY_GUIDELINES: LegalDocument = {
  slug: 'community-guidelines',
  title: 'Community Guidelines',
  status: 'draft',
  version: LEGAL_VERSIONS.communityGuidelines,
  lastUpdated: '2026-07-18',
  sections: [
    {
      heading: 'Harassment and bullying',
      body: 'Do not target other users with repeated unwanted contact, insults, or behaviour intended to demean or intimidate them. This includes coordinated harassment campaigns.',
    },
    {
      heading: 'Hate and discrimination',
      body: 'Do not post content that attacks or dehumanises people based on protected characteristics such as race, ethnicity, religion, gender, sexual orientation, or disability.',
    },
    {
      heading: 'Threats and violence',
      body: 'Do not post credible threats of violence, incite others to violence, or glorify violent acts against specific people or groups.',
    },
    {
      heading: 'Sexual exploitation and child safety',
      body: 'We have zero tolerance for content that sexualises, exploits, or endangers minors. [Placeholder: the specific reporting workflow to law enforcement and child-safety organisations will be finalised with legal and trust & safety counsel before public launch.]',
    },
    {
      heading: 'Self-harm and dangerous behaviour',
      body: 'Do not post content that promotes or encourages suicide, self-harm, or dangerous challenges. [Placeholder: specific crisis-resource partnerships and in-app support prompts are under development.]',
    },
    {
      heading: 'Scams, spam and impersonation',
      body: 'Do not use Feed Forward to run scams, distribute spam, or impersonate another person, brand, or organisation in a misleading way.',
    },
    {
      heading: 'Privacy violations and doxxing',
      body: "Do not share another person's private information — such as their home address, phone number, or financial details — without their consent.",
    },
    {
      heading: 'Misinformation and manipulated media',
      body: '[Placeholder: our policy on misinformation and manipulated or synthetic media, including any labelling requirements, is under development and will be finalised with legal and policy review before public launch.]',
    },
    {
      heading: 'Intellectual property infringement',
      body: "Do not post content that infringes someone else's copyright, trademark, or other intellectual property rights. [Placeholder: a formal takedown-notice process will be published as part of the planned Copyright Policy.]",
    },
    {
      heading: 'Reporting, moderation and appeals',
      body: 'You can report content or accounts directly from the app. We review reports and take action based on these Guidelines. If your content is removed or your account is restricted, you will be able to request a review. [Placeholder: the specific appeals timeline and process is under development.]',
    },
    {
      heading: 'Enforcement consequences',
      body: '[Placeholder: violations may result in content removal, feature restrictions, temporary suspension, or permanent account termination depending on severity and history; the detailed enforcement ladder is under development with trust & safety and legal review.]',
    },
  ],
};
