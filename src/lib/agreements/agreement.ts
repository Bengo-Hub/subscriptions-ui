import type { AgreementReason } from '@/types/agreement';

export interface TermsBlock {
  kind: 'title' | 'heading' | 'text';
  text: string;
}

/**
 * Reads the general terms the way the PDF does: "# " is the title, "## " a section and a blank line
 * ends a paragraph.
 */
export function termsBlocks(terms: string): TermsBlock[] {
  return terms
    .replace(/\r\n/g, '\n')
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      if (p.startsWith('## ')) return { kind: 'heading', text: p.slice(3) };
      if (p.startsWith('# ')) return { kind: 'title', text: p.slice(2) };
      return { kind: 'text', text: p };
    });
}

const WAITING: Record<AgreementReason, { title: string; body: string }> = {
  first: {
    title: 'Please accept your plan agreement',
    body: 'Read what your plan includes and what you pay, then accept it for your business. It takes about five minutes.',
  },
  terms: {
    title: 'Our general terms changed',
    body: 'Please read the new version and accept it for your business.',
  },
  plan: {
    title: 'Your plan changed',
    body: 'Please read and accept the agreement of your new plan.',
  },
  price: {
    title: 'The price of your plan changed',
    body: 'Please read and accept the agreement with the new price.',
  },
};

/** What to tell a company that still has to accept. */
export const waitingText = (reason?: AgreementReason) => WAITING[reason ?? 'first'];

/** The date and time in Kenya, as the accepted PDF prints them. */
export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Nairobi' });

/** First name and family name are needed: the full name stands in place of a signature. */
export const isFullName = (name: string) => name.trim().split(/\s+/).length >= 2 && /\p{L}/u.test(name);

export const isJobTitle = (title: string) => title.trim().length >= 2 && /\p{L}/u.test(title);
