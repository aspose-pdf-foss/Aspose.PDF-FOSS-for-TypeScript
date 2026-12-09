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
