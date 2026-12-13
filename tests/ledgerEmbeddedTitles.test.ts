import { describe, expect, test } from 'bun:test';

const layout = await Bun.file('src/ledger/LedgerLayout.module.scss').text();

// The rule inside `.embedded` that hides embedded pages' own titles.
const titleRule = (): string => {
  const embedded = layout.slice(layout.indexOf('.embedded {'));
  const start = embedded.indexOf('header:has(> h1:only-child) {');
  if (start < 0) throw new Error('embedded title rule not found');
  return embedded.slice(start, embedded.indexOf('}', start));
};

describe('Ledger embedded page titles', () => {
  // Upstream marks these h1s as useRevealGroup targets. Stopping a running
  // animation on a display: none element throws in commitStyles, which
  // crashed /ledger/config when leaving it before the reveal finished.
  test('are hidden without display: none so reveal animations can stop', () => {
    const rule = titleRule();
    expect(rule).not.toMatch(/display:\s*none/);
    expect(rule).toMatch(/visibility:\s*hidden/);
    expect(rule).toMatch(/position:\s*absolute/);
  });
});
