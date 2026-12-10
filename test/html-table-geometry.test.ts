import { describe, expect, it } from 'vitest';
import { Document, LinkAnnotation, PageFormat } from '../src/index.js';

function render(table: string) {
  const doc = Document.New();
  return doc.AddHtml('<!doctype html><body style="margin:0">' + table, {
    format: PageFormat.custom(340, 400), marginLeft: 20, marginRight: 20,
  }).pages[0].GetTextFragments();
}

describe('HTML table geometry', () => {
  it('reserves the percentage columns of a three-cell agenda row', () => {
    const text = render('<table width="100%" cellpadding="0" cellspacing="0" style="font-size:10pt"><tr>'
      + '<td width="4%">&nbsp;</td><td width="4%">1.</td>'
      + '<td>Approve the agreement and plan at the next meeting, after reviewing the proposal '
      + 'and considering the resolutions outlined in the materials accompanying this notice. '
      + 'A copy of the proposed agreement is attached for review before the vote.</td></tr></table>')
      .filter(fragment => fragment.text.trim() !== '');
    expect(text[0].text).toMatch(/^1\. Approve/);
    expect(text[0].quad[0]).toBeCloseTo(32, 1);
    expect(text[1].quad[0]).toBeCloseTo(44, 1);
  });

  it('uses the percentage hints in an empty width row', () => {
    const text = render('<table width="100%" cellpadding="0" cellspacing="0"><tr>'
      + '<td width="20%"></td><td width="50%"></td><td width="30%"></td></tr>'
      + '<tr><td>First</td><td>Second</td><td>Third</td></tr></table>');
    expect(text.find(f => f.text === 'First')?.quad[0]).toBeCloseTo(20, 1);
    expect(text.find(f => f.text === 'Second')?.quad[0]).toBeCloseTo(80, 1);
    expect(text.find(f => f.text === 'Third')?.quad[0]).toBeCloseTo(230, 1);
  });

  it('respects table and cell width hints with author CSS overriding the attributes', () => {
    const text = render('<style>table { width:80% } td:first-child { width:25% }</style>'
      + '<table width="100%" cellpadding="0" cellspacing="0"><tr>'
      + '<td width="50%">First</td><td>Second</td></tr></table>');
    expect(text.find(f => f.text === 'Second')?.quad[0]).toBeCloseTo(80, 1);
  });

  it('uses zero HTML padding and lets CSS set an individual cell side', () => {
    const text = render('<table cellpadding="0" cellspacing="0"><tr>'
      + '<td width="50%" style="padding-left:8px">First</td>'
      + '<td width="50%">Second</td></tr></table>');
    expect(text.find(f => f.text === 'First')?.quad[0]).toBeCloseTo(26, 1);
    expect(text.find(f => f.text === 'Second')?.quad[0]).toBeCloseTo(170, 1);
  });

  it('renders an empty spacer column without authored widths', () => {
    const text = render('<style>td { padding:0 }</style><table cellspacing="0"><tr>'
      + '<td>First</td><td></td><td>Third</td></tr></table>');
    expect(text.map(f => f.text)).toEqual(['First', 'Third']);
  });

  it.each(['0', '0%', '1'])('keeps content and spacing in a table whose width="%s" is too small', (width) => {
    const text = render(`<table width="${width}" cellspacing="8"><tr>
      <td>Report</td><td style="font-family:monospace">Information</td></tr></table><p>Following</p>`);
    const report = text.find(f => f.text === 'Report');
    const information = text.find(f => f.text === 'Information');
    expect(report).toBeDefined();
    expect(information).toBeDefined();
    expect(information!.quad[1]).toBeCloseTo(report!.quad[1], 4);
    expect(information!.quad[0] - report!.quad[2]).toBeGreaterThanOrEqual(6);
    expect(text.some(f => f.text === 'Following')).toBe(true);
  });

  it('gives a width-only row no text height and centers a cell with legacy alignment', () => {
    const withWidthRow = render('<table cellpadding="0" cellspacing="0"><tr>'
      + '<td width="50%"></td><td width="50%"></td></tr>'
      + '<tr><td>First</td><td align="center">Second</td></tr></table>');
    const withoutWidthRow = render('<table cellpadding="0" cellspacing="0">'
      + '<tr><td width="50%">First</td><td width="50%" align="center">Second</td></tr></table>');
    expect(withWidthRow[0].quad[1]).toBeCloseTo(withoutWidthRow[0].quad[1], 3);
    const centered = withWidthRow.find(f => f.text === 'Second')!;
    expect((centered.quad[0] + centered.quad[2]) / 2).toBeCloseTo(245, 1);
  });

  it.each([
    ['<td height="8" colspan="2"></td>', 6],
    ['<td height="20" style="padding:3px"></td>', 19.5],
    ['<td height="20" style="height:3px"></td>', 2.25],
    ['<td height="20%"></td>', 0],
  ])('keeps the height of an empty table row with %s', (cell, height) => {
    const table = '<table cellpadding="0" cellspacing="0" style="font:10px/12px serif">'
      + '<tr><td>First</td><td></td></tr>';
    const after = '<tr><td>Next</td><td></td></tr></table>';
    const baseline = (markup: string) => render(markup).find(f => f.text === 'Next')!.quad[1];
    expect(baseline(table + after) - baseline(`${table}<tr>${cell}</tr>${after}`)).toBeCloseTo(height, 4);
  });

  it('uses the row height as a minimum and lets taller cell content win', () => {
    const fragments = render('<table cellpadding="0" cellspacing="0" style="font:10px/12px serif">'
      + '<tr height="24"><td valign="top">First</td></tr>'
      + '<tr style="height:6px"><td valign="top">Next<br>More</td></tr>'
      + '<tr><td valign="top">Last</td></tr></table>');
    const baseline = (word: string) => fragments.find(f => f.text === word)!.quad[1];
    expect(baseline('First') - baseline('Next')).toBeCloseTo(18, 4);
    expect(baseline('Next') - baseline('Last')).toBeCloseTo(18, 4);
  });

  it('applies a spanning cell height to the full span', () => {
    const markup = (height: number) => '<table cellpadding="0" cellspacing="0" style="font:10px/12px serif">'
      + `<tr><td rowspan="2" height="${height}"></td><td>First</td></tr>`
      + '<tr><td>Next</td></tr><tr><td colspan="2">Last</td></tr></table>';
    const baseline = (height: number) => render(markup(height)).find(f => f.text === 'Last')!.quad[1];
    expect(baseline(0) - baseline(40)).toBeCloseTo(12, 4);
  });

  it('preserves legacy cell spacing around and between equal-width cells', () => {
    const text = render('<table width="100%" cellpadding="0" cellspacing="8"><tr>'
      + '<td width="50%">First</td><td width="50%">Second</td></tr>'
      + '<tr><td>Third</td><td>Fourth</td></tr></table>');
    const first = text.find(f => f.text === 'First')!;
    const second = text.find(f => f.text === 'Second')!;
    const third = text.find(f => f.text === 'Third')!;
    expect(first.quad[0]).toBeCloseTo(26, 1);
    expect(second.quad[0]).toBeCloseTo(173, 1);
    expect(first.quad[1] - third.quad[1]).toBeCloseTo(20.4, 1);
  });
});

it.each([
  ['row', '<tr id="target"><td>Target</td></tr>'],
  ['row group', '<tbody id="target"><tr><td>Target</td></tr></tbody>'],
])('links to the placed top of a table %s', (_kind, target) => {
  const doc = Document.New();
  const { page } = doc.AddPage(PageFormat.custom(300, 240));
  const { skipped } = page.AddHtml(`
    <style>body,p {margin:0;font-size:12pt;line-height:16pt}</style>
    <p><a href="#target">Jump</a></p>
    <table cellpadding="0" cellspacing="8">
      <tbody><tr><td>Before</td></tr></tbody>
      ${target}
    </table>
  `, [53, 47, 150, 100]);
  const link = page.Annotations.find(a => a instanceof LinkAnnotation);
  expect(link?.Dest).toMatchObject({ page: 1, view: { type: 'XYZ', left: 59, top: 103 } });
  expect(skipped.filter(r => r.construct === 'link')).toEqual([]);
});

it('preserves a row fragment when a nested table flattens into the outer cell', () => {
  const doc = Document.New();
  const { page } = doc.AddPage(PageFormat.custom(300, 240));
  page.AddHtml(`
    <style>body,p {margin:0;font-size:12pt;line-height:16pt}</style>
    <p><a href="#target">Jump</a></p>
    <table cellpadding="0" cellspacing="0"><tr><td>Before
      <table><tr id="target"><td>Target</td></tr></table>
    </td></tr></table>
  `, [53, 47, 150, 100]);
  const link = page.Annotations.find(a => a instanceof LinkAnnotation);
  const target = page.GetTextFragments().find(f => f.text === 'Target')!;
  expect(link?.Dest).toMatchObject({
    page: 1, view: { type: 'XYZ', left: target.quad[0], top: target.quad[1] + 12 },
  });
});

it('tags each repeated inline header with its own local link', () => {
  const doc = Document.New();
  const { pages } = doc.AddHtml(`
    <style>body{margin:0} table{border-spacing:0;font:12px/24px Arial} td,th{padding:0}</style>
    <table><thead><tr><th>Title <span style="display:inline-flex"><a href="#end">Jump</a></span></th></tr></thead>
    <tbody><tr><td>First</td></tr><tr><td>Second</td></tr><tr><td>Third</td></tr></tbody></table>
    <p id="end">End</p>
  `, {
    format: PageFormat.custom(120, 47),
    marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0, tagged: true,
  });
  expect(pages.length).toBeGreaterThan(1);
  const saved = Document.Open(doc.Save());
  const table = saved.GetStructTree()!.Children[0].Children.find(e => e.Type === 'Table')!;
  const headers = table.Children.flatMap(r => r.Children).filter(c => c.Type === 'TH');
  expect(headers.length).toBeGreaterThan(1);
  for (const header of headers) expect(header.GetText()).toMatch(/^Title\s+Jump$/);
  const links = saved.Pages.flatMap(p => [...p.Annotations]).filter(a => a instanceof LinkAnnotation);
  expect(links).toHaveLength(headers.length);
  for (const link of links) expect(link.Dest).toMatchObject({ page: saved.Pages.length });
});

it.each(['Charlie', ''])('resolves both inline box edges with trailing text "%s"', trailing => {
  const doc = Document.New();
  const { page } = doc.AddPage(PageFormat.custom(240, 150));
  page.AddHtml(`
    <style>body,p{margin:0} table{border-spacing:0} td{padding:0}</style>
    <p><a href="#before">Before</a> <a href="#after">After</a></p>
    <table><tr><td><span id="before"></span><span style="display:inline-flex;width:60px">Bravo</span><span id="after"></span>${trailing}</td></tr></table>
  `, [12, 12, 210, 115]);
  const links = [...page.Annotations].filter(a => a instanceof LinkAnnotation);
  expect(links).toHaveLength(2);
  const [before, after] = links.map(a => {
    const dest = a.Dest;
    return dest && 'view' in dest && dest.view?.type === 'XYZ' ? dest.view.left ?? NaN : NaN;
  });
  expect(after - before).toBeCloseTo(45, 5);
});
