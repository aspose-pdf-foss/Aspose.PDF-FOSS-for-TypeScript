import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { LinkAnnotation } from '../src/annotation.js';
import { Document } from '../src/document.js';
import { PageFormat } from '../src/pageformat.js';

// Chrome 152 print at 320 × 200 CSS px and zero page margins. This small
// fixture uses the filing's pattern of an empty width row, a break paragraph
// before a rule, and local navigation to a named heading and a cover ID.
const html = '<!doctype html><style>html,body,p{margin:0}body{font:12px/16px Courier New,monospace}'
  + 'table{font:inherit}h2{font-size:12px;line-height:16px;margin:0}</style>'
  + '<P id="cover"><A HREF="#details">Details</A></P>'
  + '<TABLE WIDTH="100%" CELLSPACING="0" CELLPADDING="0">'
  + '<TR><TD WIDTH="20%"></TD><TD WIDTH="30%"></TD><TD WIDTH="50%"></TD></TR>'
  + '<TR><TD>A</TD><TD ALIGN="center">B</TD><TD ALIGN="right">C</TD></TR></TABLE>'
  + '<P Style="page-break-before:always"><HR SIZE="3" WIDTH="100%">'
  + '<H2><A NAME="details"></A>Record details</H2>'
  + '<TABLE CELLPADDING="0" CELLSPACING="0"><TR><TD><A HREF="#cover">Return</A></TD></TR></TABLE>';

it('keeps filing-style table widths, explicit pagination, and two-way navigation together', () => {
  const doc = Document.New();
  const result = doc.AddHtml(html, {
    format: PageFormat.custom(240, 150), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  expect(result.unsupported.map(({ property, reason }) => [property, reason])).toEqual([]);
  expect(result.skipped.map(({ construct, detail }) => [construct, detail])).toEqual([]);

  const saved = Document.Open(doc.Save());
  expect(saved.Pages).toHaveLength(2);
  const [cover, details] = saved.Pages;
  expect(cover.GetText()).toContain('Details');
  expect(details.GetText()).toContain('Record details');
  const row = cover.GetTextFragments();
  for (const [label, expected] of [['A', 0], ['B', 81.30], ['C', 234.63]] as const) {
    expect(row.find(fragment => fragment.text === label)?.quad[0]).toBeCloseTo(expected, 1);
  }

  const named = new Map(saved.GetNamedDestinations().map(({ name, dest }) => [name, dest]));
  const links = saved.Pages.map(page => page.Annotations.filter((a): a is LinkAnnotation => a instanceof LinkAnnotation));
  expect(links.map(annotations => annotations.length)).toEqual([1, 1]);
  const destinations = links.map(([link]) => {
    const dest = link.Dest;
    return dest && 'name' in dest ? named.get(dest.name) : dest;
  });
  expect(destinations.map(dest => dest && 'page' in dest ? dest.page : undefined)).toEqual([2, 1]);
  const heading = details.GetTextFragments().find(fragment => fragment.text.includes('Record details'))!;
  const target = destinations[0];
  const top = target && 'view' in target && target.view?.type === 'XYZ' ? target.view.top : undefined;
  expect(top).toBeGreaterThanOrEqual(heading.quad[1]);
  expect(top).toBeLessThan(heading.quad[1] + 16);
});

it.each([
  '<p>AV AV</p>',
  '<table><tr><td>AV AV</td></tr></table>',
])('uses embedded-font kerning when deciding whether %s fits on one line', content => {
  const font = readFileSync(new URL('../fonts/LiberationSerif-Regular.ttf', import.meta.url));
  const doc = Document.New();
  // 28.5 pt fits only when the pair adjustments across the space are counted.
  doc.AddHtml('<style>@font-face{font-family:Probe;src:url(probe.ttf)}'
    + 'body,p,td{margin:0;padding:0;font:10pt/12pt Probe}table{width:38px;border-spacing:0}</style>'
    + content + '<p>End</p>', {
    format: PageFormat.custom(28.5, 24), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
    resolveFont: () => font,
  });
  const pages = Document.Open(doc.Save()).Pages;
  expect(pages.map(page => page.GetText().trim())).toEqual(['AV AV\nEnd']);
  const [line] = pages[0].GetTextFragments();
  expect(line.quad[2] - line.quad[0]).toBeCloseTo(28.08, 1);
});

it('matches the embedded-font size threshold at an indented HTML line', () => {
  const font = readFileSync(new URL('../fonts/LiberationSerif-Regular.ttf', import.meta.url));
  const line = '(E) is delivered to the responsible organization at its principal executive offices at the following time:';
  const render = (size: string) => {
    const doc = Document.New();
    doc.AddHtml('<style>@font-face{font-family:Probe;src:url(probe.ttf)}body,p{margin:0}'
      + `p{font:${size}/12pt Probe;text-indent:13%}</style><p><a href="https://example.test/">${line}</a></p>`, {
      format: PageFormat.custom(500, 48), marginLeft: 21, marginRight: 12.5, marginTop: 6, marginBottom: 6,
      resolveFont: () => font,
    });
    return Document.Open(doc.Save()).Pages[0];
  };
  const layoutWidth = (page: ReturnType<typeof render>) => {
    const [link] = page.Annotations;
    expect(link).toBeInstanceOf(LinkAnnotation);
    const [left, , right] = link.Rect!;
    return right - left;
  };

  // Chrome 158 measures the same Liberation Serif glyphs at 405.797 pt for
  // 10 pt, but at 406.102 pt for 13.34 CSS px. The indent leaves 405.855 pt.
  const page = render('10pt');
  expect(page.MediaBox).toEqual([0, 0, 500, 48]);
  expect(page.GetText().trim()).toBe(line);
  const [fragment] = page.GetTextFragments();
  expect(fragment.quad[0]).toBeCloseTo(81.645, 4);
  expect(fragment.fontSize).toBeCloseTo(9.9975, 6);
  expect(layoutWidth(page)).toBeCloseTo(405.797, 2);
  expect(layoutWidth(render('13.329px'))).toBeCloseTo(405.492, 2);
  expect(layoutWidth(render('8.03px'))).toBeCloseTo(244.453, 2);
  expect(layoutWidth(render('8.11px'))).toBeCloseTo(246.586, 2);
  expect(render('13.34px').GetText().trim()).toBe(line.replace(' time:', '\ntime:'));
});

it('keeps the fallback line of an unresolved table image in the row at a page break', () => {
  // Chrome 158 places LOGO at x=12 pt and the footer on the second 50 pt page.
  const font = readFileSync(new URL('../fonts/LiberationSerif-Regular.ttf', import.meta.url));
  const doc = Document.New();
  const requests: string[][] = [];
  const result = doc.AddHtml('<!doctype html><style>@font-face{font-family:Probe;src:url(probe.ttf)}'
    + 'body,table,p,td{margin:0;padding:0;border-spacing:0}body{font:10pt Probe}'
    + 'table{width:100%;border-collapse:collapse;font:8pt Probe}td{vertical-align:bottom}'
    + 'td:first-child{width:51%;vertical-align:top}.spacer{font-size:24pt;margin-bottom:1pt}</style>'
    + '<table><tr><td><p><img src="missing.png" alt="LOGO"></p><p class="spacer">&nbsp;</p></td>'
    + '<td><p>First line</p><p>Second line</p><p>Third line</p><p>Fourth line</p></td></tr></table>'
    + '<p>Footer</p>', {
    format: PageFormat.custom(240, 50), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
    resolveFont: () => font,
    resolveImage: (src, alt) => { requests.push([src, alt]); return undefined; },
  });
  expect(requests).toEqual([['missing.png', 'LOGO']]);
  expect(result.skipped.filter(r => r.construct === 'image').map(r => [r.kind, r.detail]))
    .toEqual([['degraded', 'missing.png']]);
  const pages = Document.Open(doc.Save()).Pages;
  expect(pages).toHaveLength(2);
  const logo = pages[0].GetTextFragments().find(f => f.text === 'LOGO');
  expect(logo?.quad[0]).toBeCloseTo(12, 1);
  expect(pages[1].GetText().trim()).toBe('Footer');
});

it('reports an unresolved table image with zero-size alternative text', () => {
  const doc = Document.New();
  const result = doc.AddHtml('<style>body,table,td,p{margin:0;padding:0;border-spacing:0}</style>'
    + '<table><tr><td><img style="font-size:0" src="missing.png" alt="LOGO"></td></tr></table><p>After</p>');
  expect(result.skipped.filter(r => r.construct === 'image').map(r => [r.kind, r.detail]))
    .toEqual([['dropped', 'missing.png']]);
  expect(doc.Pages[0].GetText().trim()).toBe('After');
});

it('wraps at the existing hyphen in a partly filled line and preserves the page continuation', () => {
  // Chrome 158 prints "alpha post-" then "effective". At 10 pt in a
  // monospace font, the compound alone already fits the 120 CSS px box.
  const doc = Document.New();
  doc.AddHtml('<style>body,p{margin:0}p{width:120px;font:10pt/12pt monospace}</style>'
    + '<p>alpha post-effective</p>', {
    format: PageFormat.custom(120, 24), marginLeft: 0, marginRight: 0, marginTop: 6, marginBottom: 6,
  });
  expect(Document.Open(doc.Save()).Pages.map(page => page.GetText().trim())).toEqual([
    'alpha post-', 'effective',
  ]);
});

it.each([
  ['nowrap', 'alpha <span> post-effective</span><br>next'],
  ['pre', 'alpha post-effective\nnext'],
])('keeps soft breaks disabled in white-space:%s while honoring a hard break', (whiteSpace, content) => {
  const doc = Document.New();
  doc.AddHtml('<style>body,p{margin:0}p{width:120px;font:10pt/12pt monospace}</style>'
    + `<p style="white-space:${whiteSpace}">${content}</p>`, {
    format: PageFormat.custom(200, 80), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  expect(doc.Pages[0].GetTextFragments().map(fragment => fragment.text)).toEqual([
    'alpha post-effective', 'next',
  ]);
});

it('honors inline nowrap while wrapping a compound across normally styled runs', () => {
  const doc = Document.New();
  doc.AddHtml('<style>body,p{margin:0}p{width:120px;font:10pt/12pt monospace}</style>'
    + '<p>alpha <span style="white-space:nowrap">post-effective</span></p>'
    + '<p>alpha post-<span style="color:red">effective</span></p>', {
    format: PageFormat.custom(120, 80), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  expect(doc.Pages[0].GetTextFragments().map(fragment => fragment.text)).toEqual([
    'alpha', 'post-effective', 'alpha post-', 'effective',
  ]);
});

it.each([
  ['', '<span style="white-space:nowrap">post-</span><span style="white-space:nowrap">effective</span>',
    ['alpha post-', 'effective']],
  ['white-space:nowrap', '<span style="white-space:normal">post-</span>effective', ['alpha post-effective']],
])('uses the containing element’s white-space at a compound’s inline boundary (%s)', (style, compound, lines) => {
  const doc = Document.New();
  doc.AddHtml('<style>body,p{margin:0}p{width:120px;font:10pt/12pt monospace}</style>'
    + `<p style="${style}">alpha ${compound}</p>`, {
    format: PageFormat.custom(160, 80), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  expect(doc.Pages[0].GetText().trim().split('\n')).toEqual(lines);
});

it('keeps nowrap text beside an inline image and collapses spaces across a fragment anchor', () => {
  const png = 'data:image/png;base64,'
    + 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const doc = Document.New();
  const result = doc.AddHtml('<style>body,p{margin:0}p{width:80px;font:10pt/12pt monospace;white-space:nowrap}</style>'
    + `<p>alpha <a id="target"></a> beta<img src="${png}" style="width:20px;height:10px">effective</p>`
    + '<p><a href="#target">Jump</a></p>', {
    format: PageFormat.custom(160, 80), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  expect(result.skipped).toEqual([]);
  const fragments = doc.Pages[0].GetTextFragments();
  expect(fragments.map(fragment => fragment.text)).toEqual(['alpha beta', 'effective', 'Jump']);
  const [before, after] = fragments;
  expect(after.quad[0] - before.quad[2]).toBeCloseTo(15);
  expect(after.quad[1]).toBeCloseTo(before.quad[1]);
});

it('measures and paints table cells with the same soft wrapping', () => {
  const doc = Document.New();
  doc.AddHtml('<style>body,p{margin:0}table{width:120px;border-spacing:0}'
    + 'td,p{padding:0;font:10pt/12pt monospace}</style>'
    + '<table><tr><td>alpha post-effective end</td></tr></table><p>After</p>', {
    format: PageFormat.custom(120, 36), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  expect(doc.Pages).toHaveLength(1);
  expect(doc.Pages[0].GetTextFragments().map(fragment => fragment.text)).toEqual([
    'alpha post-', 'effective end', 'After',
  ]);
});

it('accounts for nowrap and hyphen breaks when fitting columns to a requested table width', () => {
  const doc = Document.New();
  doc.AddHtml('<style>body{margin:0}table{width:100px;border-spacing:0}'
    + 'td{padding:0;font:10pt/12pt monospace}</style>'
    + '<table><tr><td style="white-space:nowrap">alpha post-effective</td><td>R</td></tr></table>'
    + '<table><tr><td>post-effective</td><td>S</td></tr></table>', {
    format: PageFormat.custom(160, 100), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  const fragments = doc.Pages[0].GetTextFragments();
  const [nowrap, head, tail, neighbor] = fragments;
  expect(fragments.map(fragment => fragment.text)).toEqual(['alpha post-effectiveR', 'post-', 'effective', 'S']);
  expect(nowrap.quad[2] - nowrap.quad[0]).toBeCloseTo(126);
  expect(neighbor.quad[2] - head.quad[0]).toBeCloseTo(75);
  expect(head.quad[1] - tail.quad[1]).toBeCloseTo(12);
});

it('reserves an inline flex box and neighboring nowrap text in the same column', () => {
  const doc = Document.New();
  doc.AddHtml('<style>body{margin:0}table{width:100px;border-spacing:0}'
    + 'td{padding:0;font:10pt/12pt monospace}</style><table><tr>'
    + '<td style="white-space:nowrap">alpha <span style="display:inline-flex;width:30px"><b>I</b></span> effective</td>'
    + '<td>R</td></tr></table>', {
    format: PageFormat.custom(160, 80), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  const fragments = doc.Pages[0].GetTextFragments();
  const rightEdge = Math.max(...fragments.map(fragment => fragment.quad[2]));
  expect(doc.Pages[0].GetText()).toContain('R');
  expect(rightEdge).toBeCloseTo(124.5);
});

it('continues a short table when repeating its header would leave no room for a body row', () => {
  const doc = Document.New();
  doc.AddHtml('<style>body{margin:0}</style><table><thead><tr><th>Heading</th></tr></thead>'
    + '<tbody><tr><td>Report</td></tr></tbody></table>', {
    format: PageFormat.custom(180, 34), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
    onPage: (_page, index) => {
      if (index >= 2) throw new Error('The table must make progress on the second page');
    },
  });
  expect(doc.Pages.map(page => page.GetText().trim())).toEqual(['Heading', 'Report']);
});

it('fits small filing paragraphs using their computed font size', () => {
  const doc = Document.New();
  doc.AddHtml('<style>body,p{margin:0}p{font-size:8pt}</style>'
    + '<p>First line</p><p>Second line</p><p>Third line</p>', {
    format: PageFormat.custom(180, 32), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  expect(doc.Pages).toHaveLength(1);
  expect(doc.Pages[0].GetTextFragments().map(fragment => fragment.text.trim())).toEqual([
    'First line', 'Second line', 'Third line',
  ]);
});

it('resolves percentage text-indent against the paragraph width before wrapping', () => {
  const doc = Document.New();
  const { page } = doc.AddPage(PageFormat.custom(160, 100));
  page.AddHtml('<style>body,p{margin:0}p{width:80px;text-indent:20%;font:10pt/12pt monospace}</style>'
    + '<p>alpha beta</p>', [20, 20, 120, 60]);
  const fragments = page.GetTextFragments();
  expect(fragments.map(fragment => fragment.text)).toEqual(['alpha', 'beta']);
  expect(fragments[0].quad[0]).toBeCloseTo(32);
  expect(fragments[1].quad[0]).toBeCloseTo(20);
});

it('hangs text past the paragraph edge and indents only the original first line', () => {
  const doc = Document.New();
  doc.AddHtml('<style>body,p{margin:0}p{width:80px;text-indent:-8px;font:10pt/12pt monospace}</style>'
    + '<p>alpha betas<br>gamma</p>', {
    format: PageFormat.custom(100, 24), marginLeft: 20, marginRight: 0, marginTop: 6, marginBottom: 6,
  });
  const fragments = doc.Pages.map(page => page.GetTextFragments());
  expect(fragments.map(lines => lines.map(fragment => fragment.text))).toEqual([['alpha betas'], ['gamma']]);
  expect(fragments[0][0].quad[0]).toBeCloseTo(14);
  expect(fragments[1][0].quad[0]).toBeCloseTo(20);
});

it('combines the baseline extents of differently sized text with the same explicit line height', () => {
  const doc = Document.New();
  doc.AddHtml('<style>body,p{margin:0;font:10pt/12pt serif}</style>'
    + '<p>First line</p><p style="font:1pt/12pt serif">x<span style="font-size:10pt">Big</span></p>'
    + '<p>Third line</p>', {
    format: PageFormat.custom(180, 90), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  expect(doc.Pages).toHaveLength(1);
  const fragments = doc.Pages[0].GetTextFragments();
  const first = fragments.find(fragment => fragment.text === 'First line')!;
  const third = fragments.find(fragment => fragment.text === 'Third line')!;
  // Chrome 159 prints the first and third baselines at depths 9pt and 36pt.
  expect(first.quad[1] - third.quad[1]).toBeCloseTo(27);
});

it.each([
  ['inside a paragraph', '<p>&nbsp;</p>'],
  ['between blocks', '&nbsp;'],
])('keeps a nonbreaking-space line %s', (_description, spacer) => {
  const doc = Document.New();
  doc.AddHtml('<style>body,p{margin:0;font:8pt/9pt serif}</style>'
    + '<p>Above</p>' + spacer + '<p>Below</p>', {
    format: PageFormat.custom(180, 90), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  const fragments = doc.Pages[0].GetTextFragments();
  const above = fragments.find(fragment => fragment.text === 'Above')!;
  const below = fragments.find(fragment => fragment.text === 'Below')!;
  expect(above.quad[1] - below.quad[1]).toBeCloseTo(18);
});

it('preserves the height and border of a spacer inside a legacy center element', () => {
  const doc = Document.New();
  doc.AddHtml('<style>body,p{margin:0;font:8pt/9pt serif}</style>'
    + '<p>Above</p><center><p style="font:12pt/3pt serif;border-bottom:1pt solid">&nbsp;</p></center>'
    + '<p>Below</p>', {
    format: PageFormat.custom(180, 90), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  const fragments = doc.Pages[0].GetTextFragments();
  const above = fragments.find(fragment => fragment.text === 'Above')!;
  const below = fragments.find(fragment => fragment.text === 'Below')!;
  expect(above.quad[1] - below.quad[1]).toBeCloseTo(13);
});
