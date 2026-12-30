import { describe, expect, it } from 'vitest';
import { isFullName, isJobTitle, termsBlocks, waitingText } from './agreement';

describe('plan agreement', () => {
  it('splits the general terms into title, sections and paragraphs', () => {
    expect(termsBlocks('# General terms\r\n\r\nFirst line.\n\n## 1. The service\n\n1.1 Text.\n\n\n1.2 More.\n')).toEqual([
      { kind: 'title', text: 'General terms' },
      { kind: 'text', text: 'First line.' },
      { kind: 'heading', text: '1. The service' },
      { kind: 'text', text: '1.1 Text.' },
      { kind: 'text', text: '1.2 More.' },
    ]);
    expect(termsBlocks('')).toEqual([]);
  });

  it('asks for a first name and a family name', () => {
    expect(isFullName('Amina Otieno')).toBe(true);
    expect(isFullName('  Amina   ')).toBe(false);
    expect(isFullName('1 2')).toBe(false);
    expect(isJobTitle('Director')).toBe(true);
    expect(isJobTitle(' - ')).toBe(false);
  });

  it('says why an agreement waits', () => {
    expect(waitingText('price').title).toMatch(/price/);
    expect(waitingText().title).toBe(waitingText('first').title);
  });
});
