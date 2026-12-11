import { describe, it, expect, vi } from 'vitest';
import { layoutRuns, layoutText, winAnsiDriver } from '../src/layout.js';
import type { FontDriver } from '../src/layout.js';
import { drawsNothing } from '../src/textcoverage.js';
import { Document } from '../src/document.js';
import { PageFormat } from '../src/pageformat.js';

/** Count real encoding work across AddMarkdown's measurement, probe and paint
 *  paths. Its drivers are created internally, so wrap the shared ESM import,
 *  as layout-overwide-cost does for the line-break analyser. Nothing is stubbed:
 *  every call still runs the actual encoder and returns its actual bytes. */
const encoded = vi.hoisted(() => ({ characters: 0 }));
vi.mock('../src/encoding.js', async (importActual) => {
  const actual = await importActual<typeof import('../src/encoding.js')>();
  return {
    ...actual,
    encodeWinAnsi: (text: string) => {
      encoded.characters += text.length;
      return actual.encodeWinAnsi(text);
    },
  };
});

const CR = winAnsiDriver('Courier');
const SIZE = 12;
const LEADING = 14.4;

/** A driver that records what it was asked about. Counting through the DRIVER
 *  rather than a module mock, because `layoutRuns` takes one as an argument —
 *  so the cost is observable from outside with nothing stubbed. */
function counting(): { driver: FontDriver; measured: number[]; probed: number[] } {
  const measured: number[] = [];
  const probed: number[] = [];
  return {
    measured,
    probed,
    driver: {
      measure: (t, fs) => { measured.push(t.length); return CR.measure(t, fs); },
      encode: (t) => CR.encode(t),
      probe: (t) => { probed.push(t.length); return CR.probe(t); },
    },
  };
}

/** `n` distinct words, so nothing can be memoized by value. */
function words(n: number): string {
  const out: string[] = [];
  for (let i = 0; i < n; i++) out.push(String(i).padStart(4, 'w'));
  return out.join(' ');
}

describe('layoutRuns measures only what the page holds (pl2h)', () => {
  it('does not wrap the text it is about to hand back as a remainder', () => {
    // Wrapping was eager — the whole text, then a prefix kept — so a page of a
    // long paragraph measured every word of the tail, TWICE (the over-wide
    // test and the greedy pack), and the tail was handed on and measured
    // again on the next page. Measured on 100,000 words before the fix: 11.1 M
    // characters through this function for 437 K of input, and 139,135 lines
    // wrapped to keep 5,470.
    const c = counting();
    const text = words(2000);
    const r = layoutRuns([{ text, driver: c.driver, fontSize: SIZE }],
      60, LEADING, LEADING, SIZE);
    // One line of 60pt at 7.2pt/char holds 8 characters — one word.
    expect(r.lines).toHaveLength(1);
    expect(r.remainder[0].text.length).toBeGreaterThan(9_000);
    // A handful of calls for the one line kept, against ~4,000 for the text.
    expect(c.measured.length).toBeLessThan(20);
    // And none of them looked at more than a line's worth of characters.
    expect(Math.max(...c.measured)).toBeLessThan(20);
  });

  it('costs the same for a long tail as for a short one', () => {
    // The sharper statement: the work is a function of what is PLACED, so
    // lengthening only the part that overflows must not change it at all.
    const short = counting();
    const long = counting();
    const rect = (d: FontDriver, text: string): void => {
      layoutRuns([{ text, driver: d, fontSize: SIZE }], 60, LEADING, LEADING, SIZE);
    };
    rect(short.driver, words(50));
    rect(long.driver, words(5000));
    expect(long.measured).toEqual(short.measured);
  });
});

describe('drawsNothing probes a prefix, not the whole text (pl2h)', () => {
  it('stops at the head when the text draws', () => {
    const c = counting();
    const text = words(5000);
    expect(drawsNothing(text, c.driver)).toBe(false);
    // `probe` ENCODES: asking about a megabyte allocates a megabyte, and a
    // paginated block asks once per page over the whole remainder.
    expect(Math.max(...c.probed)).toBeLessThanOrEqual(64);
  });

  it('still probes all of it when the head draws nothing, so the answer holds', () => {
    const c = counting();
    // 80 characters WinAnsi cannot encode, then one it can: the prefix draws
    // nothing, so the fast path must not answer.
    const text = `${'一'.repeat(80)}a`;
    expect(drawsNothing(text, c.driver)).toBe(false);
    expect(Math.max(...c.probed)).toBe(text.length);
  });

  it('answers true for a text no part of which draws', () => {
    expect(drawsNothing('一'.repeat(200), CR)).toBe(true);
  });
});

describe('a long paragraph paginates with linear encoding work (pl2h, 92qb)', () => {
  it('doubling the text roughly doubles the work rather than quadrupling it', () => {
    // Before the fix each doubling cost 4x: 100,000 words took 26.4 s through
    // AddHtml and 6.2 s through AddMarkdown, and 400,000 did not finish in
    // two minutes. Wall-clock ratios still flaked under CPU contention (92qb):
    // scheduling can delay just one sample. Count characters through the real
    // encoder instead: eager wrapping and whole-tail probes both encode the
    // remaining text once per page, so their work grows quadratically.
    const run = (n: number): { characters: number; length: number } => {
      const text = `${words(n)} `;
      const doc = Document.New();
      encoded.characters = 0;
      doc.AddMarkdown(text);
      const characters = encoded.characters;
      // A no-op or a truncated render must not pass by doing no work. Snapshot
      // before extraction, which is outside the operation being measured.
      expect(characters).toBeGreaterThan(text.length);
      expect(doc.Pages.length).toBeGreaterThan(10);
      expect(doc.Pages.at(-1)!.GetText()).toContain(String(n - 1));
      return { characters, length: text.length };
    };
    const a = run(8000);
    const b = run(16_000);
    expect(b.characters).toBeLessThan(a.characters * 3);
    // Also cap work per input character, allowing margin for measurement,
    // coverage and painting.
    expect(a.characters).toBeLessThan(a.length * 12);
    expect(b.characters).toBeLessThan(b.length * 12);
  });
});

describe('grid paragraph widow lookahead (f2jz.31)', () => {
  it.each(['hard', 'soft'])('reuses verified lines across %s-wrapped continuations', wrap => {
    const text = words(wrap === 'hard' ? 801 : 1602);
    const source = wrap === 'hard' ? text.replaceAll(' ', '<br>') : text;
    const print = (widows: number) => {
      const doc = Document.New();
      encoded.characters = 0;
      doc.AddHtml('<style>body,p{margin:0;font:10pt/12pt monospace}</style><div style="display:grid">'
        + `<p style="widows:${widows}">${source}</p></div>`, {
        format: PageFormat.custom(60, 120), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
      });
      const characters = encoded.characters;
      const pages = doc.Pages.map(page => page.GetText().trim().split(/\s+/));
      expect(pages.flat()).toEqual(text.split(' '));
      expect(pages).toHaveLength(81);
      return { pages, characters };
    };

    const normal = print(2);
    const bounded = print(199);
    const large = print(799);
    const shortPageWords = wrap === 'hard' ? 2 : 4;
    const expected = text.split(' ');
    expect(large.pages[0]).toEqual(expected.slice(0, shortPageWords));
    const tailStart = wrap === 'hard' ? 600 : 1200;
    expect(bounded.pages[60]).toEqual(expected.slice(tailStart, tailStart + shortPageWords));
    expect(large.characters).toBeLessThan(normal.characters * 1.3);
    expect(bounded.characters).toBeLessThan(normal.characters * 1.3);
  });

  it('counts wrapped lines again when a continuation gets a narrower width', () => {
    const original = [
      { text: 'w000 w001 w002 w003 w004 ', driver: CR, fontSize: 10 },
      { text: 'w005 w006 w007 w008 w009 w010', driver: CR, fontSize: 10 },
    ];
    const keep = { orphans: 1, widows: 5 };
    const wide = layoutRuns(original, 60, 24, 12, 10, 0, undefined, undefined, false, undefined, keep,
      { offset: 0, shared: {} });
    expect(wide.lines.map(line => line.text)).toEqual(['w000 w001']);
    const runs = wide.remainder.map(({ run, text }) => ({ ...original[run], text }));
    const narrow = layoutRuns(runs, 30, 24, 12, 10, 0, undefined, undefined, false, undefined, keep, wide.lookahead);
    expect(narrow.lines.map(line => line.text)).toEqual(['w002', 'w003']);
    expect(narrow.remainder).toEqual([
      { run: 0, text: 'w004 ' }, { run: 1, text: 'w005 w006 w007 w008 w009 w010' },
    ]);
  });
});

describe('the remainder is re-flowed identically however it is cut', () => {
  it('a page-by-page walk yields exactly the lines one unbounded call does', () => {
    // The fence for the whole change: laziness must not move a single line.
    const text = 'one two three four five\nsecond paragraph here and a little more';
    const width = 80;
    const all = layoutText(text, CR, SIZE, width, 10_000, LEADING).lines.map((l) => l.text);
    const walked: string[] = [];
    let rest = text;
    while (rest !== '') {
      const r = layoutText(rest, CR, SIZE, width, LEADING, LEADING);
      expect(r.lines.length).toBe(1);
      walked.push(r.lines[0].text);
      rest = r.remainder;
    }
    expect(walked).toEqual(all);
  });
});
