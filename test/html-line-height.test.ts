import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Document, PageFormat } from '../src/index.js';
import { parseSfnt } from '../src/sfnt.js';
import { documentFamilyResolver } from '../src/cssfont.js';
import { resolveFamily } from '../src/mdstyle.js';
import { visitContent } from '../src/text.js';

const faces = ['Serif', 'Sans', 'Mono'].map(face => {
  const bytes = readFileSync(new URL(`../fonts/Liberation${face}-Regular.ttf`, import.meta.url));
  return `@font-face{font-family:Metric${face};src:url(data:font/ttf;base64,${bytes.toString('base64')})}`;
}).join('');

const lines = 'AAA<br>BBB';

function advance(markup: string, extraStyle = ''): number {
  const doc = Document.New();
  doc.AddHtml(`<!doctype html><style>${faces}body,p,table,td{margin:0;padding:0;border-spacing:0}${extraStyle}</style>${markup}`, {
    format: PageFormat.custom(260, 240), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  const [page] = Document.Open(doc.Save()).Pages;
  const fragments = page.GetTextFragments();
  const first = fragments.find(fragment => fragment.text === 'AAA')!;
  const second = fragments.find(fragment => fragment.text === 'BBB')!;
  return first.quad[1] - second.quad[1];
}

describe('HTML normal line height', () => {
  // Chrome 158 on Windows, with both repository fonts loaded through
  // @font-face. These are the measured two-line advances in PDF points.
  it.each([
    ['Serif', 8, 8.25], ['Serif', 10, 12], ['Serif', 12, 13.5],
    ['Sans', 8, 9], ['Sans', 10, 11.25], ['Sans', 12, 13.5],
  ] as const)('uses the Metric%s font at %i pt in paragraphs and table cells', (face, size, expected) => {
    const style = `font-family:Metric${face};font-size:${size}pt`;
    expect(advance(`<p style="${style}">${lines}</p>`)).toBeCloseTo(expected);
    expect(advance(`<table><tr><td style="${style}">${lines}</td></tr></table>`)).toBeCloseTo(expected);
  });

  it('uses the paragraph font when its inline runs all use a shorter font', () => {
    const inline = `<span style="font-family:MetricSerif">${lines}</span>`;
    expect(advance(`<p style="font:8pt MetricSans">${inline}</p>`)).toBeCloseTo(9);
  });

  it('lets a taller inline font enlarge lines in a paragraph or table cell', () => {
    const inline = `<span style="font-family:MetricSans">${lines}</span>`;
    const style = 'font:8pt MetricSerif';
    expect(advance(`<p style="${style}">${inline}</p>`)).toBeCloseTo(9);
    expect(advance(`<table><tr><td style="${style}">${inline}</td></tr></table>`)).toBeCloseTo(9);
  });

  it('retains the Flow default for a built-in font', () => {
    expect(advance(`<p style="font:8pt serif">${lines}</p>`)).toBeCloseTo(9.6);
  });

  it('uses the typographic line metrics when the font explicitly selects them', () => {
    const bytes = readFileSync(new URL('../fonts/LiberationSerif-Regular.ttf', import.meta.url));
    const table = parseSfnt(bytes).table('OS/2')!;
    const metrics = new DataView(table.buffer, table.byteOffset, table.byteLength);
    metrics.setUint16(0, 4);
    metrics.setUint16(62, metrics.getUint16(62) | 0x80);
    metrics.setInt16(68, 1536);
    metrics.setInt16(70, -512);
    metrics.setInt16(72, 512);
    const face = `@font-face{font-family:Typographic;src:url(data:font/ttf;base64,${bytes.toString('base64')})}`;
    // At 8 pt the three font-unit metrics scale to 8, 3 and 3 CSS px.
    expect(advance(`<p style="font:8pt Typographic">${lines}</p>`, face)).toBeCloseTo(10.5);
  });
});

it.each([[1, 39.25, 0.21], [8, 31.75, 1.7]])(
  'keeps the descenders of a %i pt line above the page bottom',
  (fontSize, firstLeading, minBaseline) => {
    const doc = Document.New();
    doc.AddHtml(`<!doctype html><style>${faces}body,p{margin:0}</style>`
      + `<p style="font:10pt/${firstLeading}pt serif">First</p><p style="font:${fontSize}pt MetricSerif">qqq</p>`, {
      format: PageFormat.custom(80, 40), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
    });
    const pages = Document.Open(doc.Save()).Pages;
    const last = pages.flatMap(page => page.GetTextFragments()).find(fragment => fragment.text === 'qqq')!;
    expect(last.quad[1]).toBeGreaterThanOrEqual(minBaseline);
  },
);

it.each([[1, 'H', 0.65], [8, 'Ǻ', 7.85]] as const)(
  'keeps the glyph ascent of a %i pt line below the page top',
  (fontSize, text, inkAscent) => {
    const doc = Document.New();
    doc.AddHtml(`<!doctype html><style>${faces}body,p{margin:0}</style>`
      + `<p style="font:${fontSize}pt MetricSerif">${text}</p>`, {
      format: PageFormat.custom(80, 40), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
    });
    const [page] = Document.Open(doc.Save()).Pages;
    const [glyph] = page.GetTextFragments();
    expect(40 - glyph.quad[1]).toBeGreaterThanOrEqual(inkAscent);
  },
);

it('keeps a later glyph from changing the fit of an earlier line in the same run', () => {
  const doc = Document.New();
  doc.AddHtml(`<!doctype html><style>${faces}body,p{margin:0}</style>`
    + '<p style="font:10pt/28pt serif">First</p><p style="font:10pt MetricSerif">AAA<br>&#506;</p>', {
    format: PageFormat.custom(80, 40), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  const [first, second] = Document.Open(doc.Save()).Pages;
  expect(first.GetTextFragments().map(fragment => fragment.text)).toContain('AAA');
  expect(second.GetTextFragments().map(fragment => fragment.text)).toContain('\u01fa');
});

it('honors an authored line height in a paragraph or on an individual table cell', () => {
  const style = 'font:8pt/14pt MetricSerif';
  expect(advance(`<p style="${style}">${lines}</p>`)).toBeCloseTo(14);
  expect(advance(`<table><tr><td style="${style}">${lines}</td></tr></table>`)).toBeCloseTo(14);
});

describe('HTML explicit line-height baseline placement', () => {
  // Chrome 158 print uses the bundled faces for MetricSerif/MetricMono and
  // Courier New for monospace. Its printed baselines snap to CSS pixels.
  it.each([
    ['a paragraph', `<p style="font:10pt/30pt MetricSerif">${lines}</p>`, 60, [18, 48]],
    ['a cell', `<table><tr><td style="font:8pt/14pt MetricSerif">${lines}</td></tr></table>`, 28, [9, 23.25]],
    ['a built-in font', `<p style="font:10pt/30pt monospace">${lines}</p>`, 60, [17.25, 47.25]],
    ['a tight line', `<p style="font:10pt/6pt MetricMono">${lines}</p>`, 12, [5.25, 11.25]],
    ['a leading blank line', `<p style="font:10pt/30pt MetricSerif"><br>${lines}</p>`, 90, [48, 78]],
  ] as const)('distributes leading around the baseline in %s', (_name, markup, height, expected) => {
    const doc = Document.New();
    const { page } = doc.AddPage(PageFormat.custom(260, 240));
    const result = page.AddHtml(`<!doctype html><style>${faces}body,p,table,td{margin:0;padding:0;border-spacing:0}</style>${markup}`,
      [0, 0, 260, 240]);
    expect(result.usedHeight).toBeCloseTo(height, 6);
    expect(result.remainder).toEqual([]);
    const [saved] = Document.Open(doc.Save()).Pages;
    const fragments = saved.GetTextFragments();
    for (const [i, text] of ['AAA', 'BBB'].entries()) {
      const line = fragments.find(fragment => fragment.text.includes(text));
      expect(line, text).toBeDefined();
      expect(Math.abs(240 - line!.quad[1] - expected[i]), text).toBeLessThan(0.75);
    }
  });

  it('aligns a list marker with the adjusted baseline of its first paragraph', () => {
    const doc = Document.New();
    const { page } = doc.AddPage(PageFormat.custom(260, 240));
    const result = page.AddHtml(`<!doctype html><style>${faces}body,ol,li,p{margin:0}</style>`
      + '<ol><li><p style="font:10pt/30pt MetricSerif">AAA</p></li></ol>', [0, 0, 260, 240]);
    expect(result.usedHeight).toBeCloseTo(30, 6);
    const saved = Document.Open(doc.Save());
    const offsets = new Map<string, number>();
    visitContent(saved, saved.Pages[0], { glyph: glyph => offsets.set(glyph.text, glyph.quad[1]) });
    expect(offsets.get('1')).toBeDefined();
    expect(offsets.get('A')).toBeDefined();
    expect(offsets.get('1')).toBeCloseTo(offsets.get('A')!, 6);
  });
});

it('fits a footer after an 8 pt spacer when generic serif uses the measured font', () => {
  const markup = '<!doctype html><style>body,p{margin:0}</style>'
    + '<p style="font:10pt/30pt serif">Start</p><p style="font-size:8pt">&nbsp;</p>'
    + '<p style="font:10pt ProbeSerif">Footer</p>';
  const font = readFileSync(new URL('../fonts/LiberationSerif-Regular.ttf', import.meta.url));
  const render = (mapSerif: boolean) => {
    const doc = Document.New();
    const fallback = documentFamilyResolver(doc);
    // Give each document fresh bytes while nv44 tracks saving a shared Buffer.
    const serif = resolveFamily(doc.AddFont(Uint8Array.from(font)));
    doc.AddHtml(markup, {
      format: PageFormat.custom(120, 51), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
      resolveFamily: families => families[0] === 'ProbeSerif' || (mapSerif && families[0] === 'serif')
        ? serif : fallback(families),
    });
    return Document.Open(doc.Save()).Pages.map(page => page.GetTextFragments()
      .map(fragment => fragment.text.trim()).filter(Boolean));
  };
  // The bundled font provides the same 8.25 pt spacer and 12 pt footer
  // advances observed with Times New Roman in the Windows Chrome probe.
  expect(render(false)).toEqual([['Start'], ['Footer']]);
  expect(render(true)).toEqual([['Start', 'Footer']]);
});
