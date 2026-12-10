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

it('keeps an explicit line height when a paragraph has a larger inline run', () => {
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
  expect(first.quad[1] - third.quad[1]).toBeCloseTo(24);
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
