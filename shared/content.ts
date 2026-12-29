/** Editable page content: the one definition shared by the server, the admin page and the tests. */

export interface TextSlot {
  readonly label: string;
  readonly max: number;
  /** Multi-line slots keep the line breaks the owner types. */
  readonly multiline: boolean;
  /** Must equal the text in index.html (a test enforces it). */
  readonly fallback: string;
}

const slot = (label: string, max: number, fallback: string, multiline = false): TextSlot => ({
  label,
  max,
  multiline,
  fallback,
});

export const TEXT_SLOTS = {
  heroEyebrow: slot('Small line above your name', 60, 'COIMBATORE · TAMIL NADU · INDIA'),
  heroTagline: slot('Headline under your name', 80, 'Making mutual funds make sense.'),
  heroIntro: slot(
    'Introduction',
    400,
    'NISM-certified in mutual fund distribution, with a focus on investor awareness. I help people understand equity, debt and hybrid funds before they invest a rupee.',
    true,
  ),
  aboutTitle: slot('About: heading', 80, 'Understanding before investing'),
  aboutText: slot(
    'About: text',
    1500,
    'Good investing starts with understanding what you own. I study how financial products work: how diversification spreads risk, how a SIP builds discipline, and how asset allocation shapes a portfolio over time. I share what I learn so the people around me can make better-informed decisions. I value continuous learning, transparency and relationships that last.',
    true,
  ),
  certTitle: slot('Certification: heading', 80, 'Certified by examination'),
  certName: slot(
    'Certificate name',
    160,
    'NISM Series V-A: Mutual Fund Distributors Certification Examination',
  ),
  certScore: slot('Exam score (a number from 0 to 100)', 3, '87'),
  certDates: slot('Certificate dates', 120, 'Issued December 2026 · Valid until December 2029'),
  degree: slot('Degree', 120, 'Master of Computer Applications (MCA)'),
  institute: slot('College or institute', 120, 'KGISL Institute of Information Management'),
  contactTitle: slot('Contact: heading', 80, 'Start a conversation'),
  contactLead: slot(
    'Contact: text',
    300,
    'Questions about mutual funds, SIPs or where to begin? Write or call.',
    true,
  ),
} as const satisfies Record<string, TextSlot>;

export type SlotName = keyof typeof TEXT_SLOTS;

export const SLOT_NAMES = Object.keys(TEXT_SLOTS) as SlotName[];

export const DEFAULT_TEXTS = Object.fromEntries(
  SLOT_NAMES.map((name) => [name, TEXT_SLOTS[name].fallback]),
) as Record<SlotName, string>;

export const DEFAULT_STRENGTHS: readonly string[] = [
  'Mutual fund distribution',
  'Financial planning',
  'Wealth management services',
  'Investor relationship management',
  'Financial markets',
  'Debt funds',
  'Hybrid funds',
  'SIP',
  'Asset allocation',
];

export const LIMITS = {
  strengths: 15,
  strength: 60,
  sections: 12,
  sectionTitle: 80,
  textBody: 3000,
  certificateItems: 12,
  certificateTitle: 120,
  certificateDate: 40,
  certificateDescription: 400,
  faqItems: 20,
  faqQuestion: 200,
  faqAnswer: 1500,
} as const;

export const CONTENT_MAX_BYTES = 64 * 1024;

export const SECTION_ID_PATTERN = /^[a-z0-9-]{1,40}$/;
export const SCORE_PATTERN = /^(100|[1-9]?[0-9])$/;

export const SECTION_TYPES = ['text', 'certificates', 'faq'] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

export interface CertificateItem {
  title: string;
  date: string;
  description: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

interface SectionBase {
  id: string;
  title: string;
  visible: boolean;
}

export type Section =
  | (SectionBase & { type: 'text'; body: string })
  | (SectionBase & { type: 'certificates'; items: CertificateItem[] })
  | (SectionBase & { type: 'faq'; items: FaqItem[] });

export interface Content {
  texts: Partial<Record<SlotName, string>>;
  /** Missing means the original list; an empty list hides it. */
  strengths?: string[];
  sections: Section[];
}

export interface ContentDefaults {
  texts: Record<SlotName, string>;
  strengths: readonly string[];
}
