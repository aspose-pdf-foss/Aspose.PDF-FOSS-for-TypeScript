import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Document, PageFormat } from '../src/index.js';
import { parseSfnt } from '../src/sfnt.js';
import { documentFamilyResolver } from '../src/cssfont.js';
import { placeElements } from '../src/flowplace.js';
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

describe('HTML line-height on mixed inline runs', () => {
  // Chrome 159 measured with the same Liberation Serif font. The fixed
  // and percentage declarations pass a length down to the larger span.
  it.each([
    ['a fixed height', '30pt', 'font-size:15pt', 'AAA', 62.25, [20.25, 50.25]],
    ['a fractional baseline depth', '31pt', 'font-size:15pt', 'AAA', 63.5, [20.25, 51.25]],
    ['a unitless height', '3', 'font-size:15pt', 'AAA', 75, [27.75, 63]],
    ['a percentage height', '300%', 'font-size:15pt', 'AAA', 62.25, [20.25, 50.25]],
    ['an inline override', '30pt', 'font-size:15pt;line-height:50pt', 'AAA', 80, [30, 68]],
    ['an override inside normal leading', 'normal', 'line-height:50pt', 'AAA', 62, [28, 59]],
    ['a nested inline override', '30pt', 'font-size:15pt;line-height:50pt',
      '<span style="font-size:10pt;line-height:10pt">AAA</span>', 80, [30, 68]],
  ] as const)('uses the computed inline and block extents for %s', (_name, height, style, text, used, baselines) => {
    const body = `<span style="${style}">${text}</span><br>BBB`;
    for (const [before, after] of [['<p', '</p>'], ['<table><tr><td', '</td></tr></table>']]) {
      const doc = Document.New();
      const { page } = doc.AddPage(PageFormat.custom(260, 240));
      const result = page.AddHtml(`<!doctype html><style>${faces}body,p,table,td{margin:0;padding:0;border-spacing:0}</style>`
        + `${before} style="font:10pt/${height} MetricSerif">${body}${after}`, [0, 0, 260, 240]);
      expect(result.usedHeight).toBeCloseTo(used, 1);
      expect(result.remainder).toEqual([]);
      const fragments = Document.Open(doc.Save()).Pages[0].GetTextFragments();
      for (const [i, label] of ['AAA', 'BBB'].entries()) {
        const line = fragments.find(fragment => fragment.text.includes(label));
        expect(line, label).toBeDefined();
        expect(Math.abs(240 - line!.quad[1] - baselines[i]), label).toBeLessThan(0.75);
      }
    }
  });

  it('fits a fixed line height on a page that splits the unitless equivalent', () => {
    const print = (height: string) => {
      const doc = Document.New();
      doc.AddHtml(`<!doctype html><style>${faces}body,p{margin:0}</style>`
        + `<p style="font:10pt/${height} MetricSerif"><span style="font-size:15pt">AAA</span><br>BBB</p>`, {
        format: PageFormat.custom(260, 64), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
      });
      return Document.Open(doc.Save()).Pages.map(page => page.GetTextFragments().map(fragment => fragment.text));
    };
    expect(print('30pt')).toEqual([['AAA', 'BBB']]);
    expect(print('3')).toEqual([['AAA'], ['BBB']]);
  });
});

describe('HTML inline list item line height', () => {
  it('uses the authored line band and fits the marker to the first text baseline', () => {
    const doc = Document.New();
    const { page } = doc.AddPage(PageFormat.custom(260, 240));
    const result = page.AddHtml('<!doctype html><style>body,ol,li{margin:0}</style>'
      + '<ol><li style="font:10pt/30pt serif">AAA</li></ol>', [0, 0, 260, 240]);
    expect(result.usedHeight).toBeCloseTo(30, 6);
    expect(result.remainder).toEqual([]);
    const baselines = new Map<string, number>();
    visitContent(doc, page, { glyph: glyph => baselines.set(glyph.text, glyph.quad[1]) });
    expect(Math.abs(240 - baselines.get('A')! - 18)).toBeLessThan(0.75);
    expect(baselines.get('1')).toBeCloseTo(baselines.get('A')!, 6);
  });

  it('resolves inherited unitless leading and overrides for individual items', () => {
    const doc = Document.New();
    const { page } = doc.AddPage(PageFormat.custom(260, 240));
    const result = page.AddHtml(`<!doctype html><style>${faces}body,ol,li{margin:0}</style>`
      + '<ol style="font:10pt/2 MetricSerif"><li>AAA<br>BBB</li><li style="font-size:15pt">CCC<br>DDD</li>'
      + '<li style="line-height:30pt">EEE</li></ol>', [0, 0, 260, 240]);
    expect(result.usedHeight).toBeCloseTo(130, 6);
    const saved = Document.Open(doc.Save());
    const baselines = new Map<string, number>();
    visitContent(saved, saved.Pages[0], { glyph: glyph => baselines.set(glyph.text, glyph.quad[1]) });
    expect(baselines.get('A')! - baselines.get('B')!).toBeCloseTo(20, 6);
    expect(baselines.get('C')! - baselines.get('D')!).toBeCloseTo(30, 6);
    for (const [ordinal, body] of [['1', 'A'], ['2', 'C'], ['3', 'E']])
      expect(baselines.get(ordinal)).toBeCloseTo(baselines.get(body)!, 6);
  });

  it('uses the same line bands for page fit and paints one marker across a split', () => {
    const doc = Document.New();
    doc.AddHtml('<!doctype html><style>body,ol,li{margin:0}</style>'
      + '<ol><li style="font:10pt/30pt serif">AAA<br>BBB</li></ol>', {
      format: PageFormat.custom(260, 45), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
    });
    expect(doc.Pages.map(page => page.GetText().trim().split(/\s+/))).toEqual([['1.', 'AAA'], ['BBB']]);
  });
});

describe('HTML zero line height', () => {
  it.each([
    ['a paragraph', '<p style="font:10pt/0 serif">AAA<br>BBB</p>'],
    ['a nested paragraph', '<div><p style="font:10pt/0 serif">AAA<br>BBB</p></div>'],
    ['an ordered list item', '<ol><li style="font:10pt/0px serif">AAA<br>BBB</li></ol>'],
    ['a table cell', '<table><tr><td style="font:10pt/0 serif">AAA<br>BBB</td></tr></table>'],
    ['a grid item', '<div style="display:grid"><div style="font:10pt/0 serif">AAA<br>BBB</div></div>'],
  ] as const)('paints both lines in %s without advancing the flow', (name, body) => {
    const doc = Document.New();
    const { page } = doc.AddPage(PageFormat.custom(260, 240));
    const result = page.AddHtml('<!doctype html><style>body,p,ol,li,table,td{margin:0;padding:0;border-spacing:0}</style>'
      + body, [0, 0, 260, 240]);
    expect(result.usedHeight).toBe(0);
    expect(result.remainder).toEqual([]);
    const text: string[] = [];
    const baselines = new Map<string, number>();
    visitContent(doc, page, { glyph: glyph => { text.push(glyph.text); baselines.set(glyph.text, glyph.quad[1]); } });
    expect(text.filter(letter => letter === 'A' || letter === 'B')).toEqual(['A', 'A', 'A', 'B', 'B', 'B']);
    expect(Math.abs(240 - baselines.get('A')! - 3)).toBeLessThan(0.75);
    expect(baselines.get('A')).toBeCloseTo(baselines.get('B')!, 6);
    if (name === 'an ordered list item') expect(baselines.get('1')).toBeCloseTo(baselines.get('A')!, 6);
  });

  it.each(['document', 'flow', 'page rectangle'] as const)('moves a zero-height prefix with its next line in a %s', entry => {
    const doc = Document.New();
    const markup = '<!doctype html><style>body,p{margin:0;font:10pt/12pt serif}</style><p>Lead</p>'
      + '<div><p style="line-height:0;orphans:1;widows:1">AAA<br><span style="line-height:30pt">BBB</span></p></div>';
    const format = PageFormat.custom(260, 36);
    const options = { format, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
      onPage: (_page, index) => { if (index >= 2) throw new Error('Expected the paragraph to complete on two pages'); },
    } satisfies Parameters<Document['NewFlow']>[0];
    if (entry === 'document') doc.AddHtml(markup, options);
    else if (entry === 'flow') {
      const flow = doc.NewFlow(options);
      flow.AddHtml(markup);
      flow.Render();
    } else {
      const rect: [number, number, number, number] = [0, 0, 260, 36];
      const first = doc.AddPage(format).page.AddHtml(markup, rect);
      expect(placeElements(doc, doc.AddPage(format).page, first.remainder, rect).remainder).toEqual([]);
    }
    expect(doc.Pages.map(page => page.GetTextFragments().map(fragment => fragment.text))).toEqual([['Lead'], ['AAA', 'BBB']]);
  });

  it.each([
    ['the next line fits', 42, 'AAA<br><span style="line-height:30pt">BBB</span>', [['Lead', 'AAA', 'BBB']]],
    ['the slice already has an advancing line', 36, '<span style="line-height:12pt">AAA</span><br>BBB<br>'
      + '<span style="line-height:30pt">CCC</span>', [['Lead', 'AAA', 'BBB'], ['CCC']]],
    ['two zero-height lines would be stranded', 36, 'AAA<br>BBB<br><span style="line-height:30pt">CCC</span>',
      [['Lead'], ['AAA', 'BBB', 'CCC']]],
  ] as const)('places a mixed-height paragraph when %s', (_case, height, body, expected) => {
    const doc = Document.New();
    doc.AddHtml('<!doctype html><style>body,p{margin:0;font:10pt/12pt serif}</style><p>Lead</p>'
      + `<p style="line-height:0;orphans:1;widows:1">${body}</p>`, {
      format: PageFormat.custom(260, height), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
      onPage: (_page, index) => { if (index >= 2) throw new Error('Expected at most two pages'); },
    });
    expect(doc.Pages.map(page => page.GetTextFragments().map(fragment => fragment.text))).toEqual(expected);
  });

  it('uses the fresh-page overflow fallback for a zero-height prefix and an oversized line', () => {
    const doc = Document.New();
    doc.AddHtml('<!doctype html><style>body,p{margin:0;font:10pt/12pt serif}</style>'
      + '<p style="line-height:0">AAA<br><span style="line-height:50pt">BBB</span></p>', {
      format: PageFormat.custom(260, 36), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
      onPage: (_page, index) => { if (index >= 2) throw new Error('Expected the oversized line to paint'); },
    });
    expect(doc.Pages.map(page => page.GetTextFragments().map(fragment => fragment.text))).toEqual([['AAA', 'BBB']]);
  });

  it('keeps placement moving when a fresh caller rectangle cannot fit the advancing line', () => {
    const doc = Document.New();
    const first = doc.AddPage(PageFormat.custom(260, 36)).page;
    const { remainder } = first.AddHtml('<p style="margin:0;font:10pt/0 serif">AAA<br>'
      + '<span style="line-height:50pt">BBB</span></p>', [0, 0, 260, 36]);
    const second = doc.AddPage(PageFormat.custom(260, 60)).page;
    expect(placeElements(doc, second, remainder, [0, 0, 260, 60]).remainder).toEqual([]);
    expect(doc.Pages.map(page => page.GetTextFragments().map(fragment => fragment.text))).toEqual([['AAA'], ['BBB']]);
  });

  it.each(['flex', 'grid'] as const)('paginates a mixed-height %s item and its sibling', display => {
    const doc = Document.New();
    doc.AddHtml('<!doctype html><style>body,p{margin:0;font:10pt/12pt serif}'
      + 'section{align-items:start;grid-template-columns:100pt 100pt}section>p{width:100pt;orphans:1;widows:1}</style>'
      + `<p>Lead</p><section style="display:${display}"><p style="line-height:0">AAA<br>`
      + '<span style="line-height:30pt">BBB</span></p><p>CCC<br>DDD<br>EEE</p></section><p>Tail</p>', {
      format: PageFormat.custom(260, 36), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
      onPage: (_page, index) => { if (index >= 3) throw new Error('Expected the layout to complete on three pages'); },
    });
    expect(doc.Pages.map(page => page.GetTextFragments().map(fragment => fragment.text)))
      .toEqual([['Lead'], ['AAA', 'BBB', 'CCC', 'DDD', 'EEE'], ['Tail']]);
  });

  it('counts zero-height text as content before a forced page break', () => {
    const doc = Document.New();
    doc.AddHtml('<!doctype html><style>body,p{margin:0;font:10pt/12pt serif}</style>'
      + '<p style="line-height:0">AAA<br>BBB</p><p style="break-before:page">Next</p>', {
      format: PageFormat.custom(260, 45), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
    });
    expect(doc.Pages.map(page => {
      const glyphs: string[] = [];
      visitContent(doc, page, { glyph: glyph => glyphs.push(glyph.text) });
      return glyphs.join('');
    })).toEqual(['AAABBB', 'Next']);
  });

  it('paints a zero-height flex item once while its neighbor continues', () => {
    const doc = Document.New();
    doc.AddHtml('<!doctype html><style>body{margin:0;font:10pt/12pt serif}section{display:flex;align-items:start}'
      + 'section>div{width:100pt;orphans:1;widows:1}</style>'
      + '<section><div style="line-height:0">AAA<br>BBB</div><div>CCC<br>DDD<br>EEE<br>FFF</div></section>', {
      format: PageFormat.custom(260, 30), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
      onPage: (_page, index) => { if (index >= 2) throw new Error('Expected the flex items to complete on two pages'); },
    });
    expect(doc.Pages.map(page => {
      const glyphs: string[] = [];
      visitContent(doc, page, { glyph: glyph => glyphs.push(glyph.text) });
      return glyphs.join('');
    })).toEqual(['AAABBBCCCDDD', 'EEEFFF']);
  });

  it('keeps the positive leading requirement for direct text authoring', () => {
    const doc = Document.New();
    const { page } = doc.AddPage(PageFormat.custom(260, 240));
    expect(() => page.AddTextBlock('AAA', [0, 0, 260, 240], { leading: 0 })).toThrow(/positive finite/);
    expect(() => page.AddTextBlock([{ text: 'AAA' }], [0, 0, 260, 240], { leading: 0 })).toThrow(/positive finite/);
    expect(() => page.AddTextBlock([{ text: 'AAA' }], [0, 0, 260, 0])).toThrow(/positive/);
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
