import { describe, expect, test } from 'bun:test';

const layout = await Bun.file('src/ledger/LedgerLayout.module.scss').text();
const theme = await Bun.file('src/ledger/theme.scss').text();

// The rule inside `.embedded` that hides embedded pages' own titles and reveal-animated back button.
const titleRule = (): string => {
  const embedded = layout.slice(layout.indexOf('.embedded {'));
  const start = embedded.indexOf('header:has(> h1:only-child) {');
  if (start < 0) throw new Error('embedded title rule not found');
  return embedded.slice(start, embedded.indexOf('}', start));
};

describe('Ledger embedded page titles', () => {
  // Upstream marks these h1s (and ModelRules .back) as useRevealGroup targets. Stopping a running
  // animation on a display: none element throws in commitStyles, which
  // crashed /ledger/config when leaving it before the reveal finished.
  test('are hidden without display: none so reveal animations can stop', () => {
    const rule = titleRule();
    expect(rule).not.toMatch(/display:\s*none/);
    expect(rule).toMatch(/visibility:\s*hidden/);
    expect(rule).toMatch(/position:\s*absolute/);
    expect(layout).toContain("ModelRules-module__back");
  });

  test('shell defines --content-center-x for embedded floating save bars', () => {
    expect(layout).toMatch(/--content-center-x:/);
  });
});

describe('Ledger theme tokens and drawn content', () => {
  test('dark theme overrides --primary-solid so primary buttons stay legible', () => {
    const darkStart = theme.indexOf("html[data-ui='ledger'][data-theme='dark']");
    const darkBlock = theme.slice(darkStart, theme.indexOf('}', darkStart));
    expect(darkBlock).toMatch(/--primary-solid:\s*var\(--primary-color\)/);
    expect(darkBlock).toMatch(/--primary-solid-hover:\s*var\(--primary-hover\)/);
  });

  test('warnings stay distinct from error red in both themes', () => {
    const lightBlock = theme.slice(0, theme.indexOf("html[data-ui='ledger'][data-theme='dark']"));
    const darkStart = theme.indexOf("html[data-ui='ledger'][data-theme='dark']");
    const darkBlock = theme.slice(darkStart, theme.indexOf('}', darkStart));
    const readVar = (block: string, name: string) =>
      block.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1]?.trim();

    expect(readVar(lightBlock, '--warning-color')).not.toBe(readVar(lightBlock, '--error-color'));
    expect(readVar(darkBlock, '--warning-color')).not.toBe(readVar(darkBlock, '--error-color'));
  });

  test('preserves editor caret, timeline chart strokes, and Select surface fills', () => {
    expect(theme).toContain('.cm-cursor');
    expect(theme).toContain('QuotaTimeline-module__windowNext');
    expect(theme).toContain('QuotaTimeline-module__swatchNext');
    expect(theme).toContain('Select-module__trigger');
    expect(theme).toContain('Select-module__dropdown');
  });
});
