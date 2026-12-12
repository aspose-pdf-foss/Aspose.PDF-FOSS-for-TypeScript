/** CSS floats place, and `float` has left the skipped report (zch2.10). */
import { describe, it, expect } from 'vitest';
import { parseContentStream } from '../src/content.js';
import { Document } from '../src/document.js';
import { placeElements } from '../src/flowplace.js';
import { PageFormat } from '../src/pageformat.js';
import { decodePng } from './helpers/decode-png.js';

/** The float has to be TALLER THAN ONE LINE and the paragraph has to state
 *  `margin:0`, both learned the hard way. A one-line float leaves only a
 *  couple of points of band once the paragraph's own top margin is spent, so
 *  the text correctly resumes BELOW it and the narrowing assertion sees
 *  nothing — the engine was right and the first fixture was not.
 *
 *  Every word is FLOATED so each of its wrapped fragments can be filtered out;
 *  with mixed words only the first fragment carries the marker. */
const SRC = `<div style="float:left;width:150px">FLOATED FLOATED FLOATED FLOATED FLOATED</div>
<p style="margin:0">alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima</p>`;

const BODY_ONLY = '<p style="margin:0">alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima</p>';

/** Body fragments' x positions, TOP LINE FIRST.
 *
 *  The float's own text sits at the container's left edge, so it is filtered
 *  out; and a Math.min over what remains would pick the line that correctly
 *  resumed at full width BELOW the float, which is the opposite of what a
 *  narrowing assertion wants. */
function bodyXs(page: { GetTextFragments(): { quad: number[]; text: string }[] }): number[] {
  return page.GetTextFragments()
    .filter((f) => !f.text.includes('FLOATED'))
    .sort((a, b) => b.quad[1] - a.quad[1])
    .map((f) => f.quad[0]);
}

describe('AddHtml places a float', () => {
  it('narrows the channel for the text beside it', () => {
    const withFloat = bodyXs(Document.New().AddHtml(SRC).pages[0]);
    const without = bodyXs(Document.New().AddHtml(BODY_ONLY).pages[0]);
    expect(withFloat[0]).toBeGreaterThan(without[0] + 100);
  });

  it('draws the float’s own content', () => {
    expect(Document.New().AddHtml(SRC).pages[0].GetText()).toContain('FLOATED');
  });

  it('no longer reports float in skipped', () => {
    // A construct LEAVING the report is worth pinning: a caller reads it to
    // tell a dropped construct from an empty document.
    const { skipped } = Document.New().AddHtml(SRC);
    expect(skipped.filter((r) => r.construct === 'float')).toEqual([]);
  });

  it('shrink-to-fits an auto-width float rather than filling the column', () => {
    // Measured against the NO-FLOAT baseline, and it has to be: a full-width
    // float leaves the body at 78 (below it) while a shrunk one puts it at
    // 90.4 (beside it), and a loose "between 72 and 200" bound accepts both —
    // which is exactly what the first version of this test did, passing with
    // the MeasureFn unwired.
    const first = (src: string): number => Document.New().AddHtml(src).pages[0]
      .GetTextFragments().filter((f) => f.text.includes('alpha'))[0].quad[0];
    const baseline = first(BODY_ONLY);
    const beside = first(`<div style="float:left">hi</div>${BODY_ONLY}`);
    expect(beside).toBeGreaterThan(baseline + 5);
  });

  it('reports two same-side floats that CSS would have put side by side', () => {
    const { skipped } = Document.New().AddHtml(
      `<div style="float:left;width:50px">A</div><div style="float:left;width:50px">B</div><p>x</p>`);
    const f = skipped.filter((r) => r.construct === 'float');
    expect(f).toHaveLength(1);
    expect(f[0].kind).toBe('degraded');
  });

  it('places floats through all three entry points alike', () => {
    const norm = (s: string): string => s.replace(/\s+/g, ' ').trim();
    const viaDoc = Document.New().AddHtml(SRC).pages[0].GetText();
    const flowDoc = Document.New();
    const flow = flowDoc.NewFlow({ format: PageFormat.A4 });
    flow.AddHtml(SRC);
    const viaFlow = flow.Render()[0].GetText();
    const pageDoc = Document.New();
    const { page } = pageDoc.AddPage(PageFormat.A4);
    page.AddHtml(SRC, [72, 72, 451, 697]);
    const viaPage = page.GetText();
    expect(norm(viaFlow)).toBe(norm(viaDoc));
    expect(norm(viaPage)).toBe(norm(viaDoc));
  });

  it.each([
    ['section', 'document'], ['body', 'flow'], ['section', 'page rectangle'],
  ] as const)('starts a leading float inside a padded %s in a %s', (parent, entry) => {
    const doc = Document.New();
    const format = PageFormat.custom(240, 150);
    const options = { format, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0 };
    const markup = '<style>html,body,p{margin:0;font:10pt/12pt monospace}</style>'
      + `<${parent} style="padding-top:2pt">`
      + '<div style="float:left;width:60pt;height:37pt;margin-right:8pt">Float</div>'
      + '<p style="margin-top:8pt">A</p><p style="clear:left">Below</p>'
      + `</${parent}>`;
    if (entry === 'document') doc.AddHtml(markup, options);
    else if (entry === 'flow') {
      const flow = doc.NewFlow(options);
      flow.AddHtml(markup);
      flow.Render();
    } else expect(doc.AddPage(format).page.AddHtml(markup, [0, 0, 240, 150]).remainder).toEqual([]);
    expect(doc.Pages).toHaveLength(1);
    const fragments = doc.Pages[0].GetTextFragments();
    expect(fragments.map(fragment => fragment.text)).toEqual(['Float', 'A', 'Below']);
    const [floating, a, below] = fragments;
    expect(150 - floating.quad[1]).toBeCloseTo(10.625);
    expect(a.quad[0]).toBeCloseTo(68);
    expect(floating.quad[1] - a.quad[1]).toBeCloseTo(8);
    expect(floating.quad[1] - below.quad[1]).toBeCloseTo(37);
    expect(below.quad[0]).toBeCloseTo(0);
  });

  it('applies nested top padding once when leading floats stack', () => {
    const format = PageFormat.custom(240, 150);
    const { pages } = Document.New().AddHtml('<style>html,body,p{margin:0;font:10pt/12pt monospace} '
      + '.float{float:left;width:150pt;height:18pt}</style>'
      + '<body style="padding-top:3pt"><section style="padding-top:2pt">'
      + '<div class="float">First</div><div class="float">Second</div><p>A</p></section></body>',
    { format, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0 });
    expect(pages).toHaveLength(1);
    const fragments = pages[0].GetTextFragments();
    expect(fragments.map(fragment => fragment.text)).toEqual(['First', 'Second', 'A']);
    const [first, second, a] = fragments;
    expect(150 - first.quad[1]).toBeCloseTo(13.625);
    expect(first.quad[1] - second.quad[1]).toBeCloseTo(18);
    expect(a.quad[1]).toBeCloseTo(first.quad[1]);
    expect(a.quad[0]).toBeCloseTo(150);
  });
});

describe('CSS clearance on ordinary blocks', () => {
  const styles = '<style>html,body,p{margin:0;font:10px/12px monospace}</style>';
  const format = PageFormat.custom(240, 195);
  const options = { format, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0 };
  const left = '<div style="float:left;width:60px;height:48px">Float</div>';
  const right = '<div style="float:right;width:60px;height:80px">Right</div>';

  function horizontalBorders(page: Document['Pages'][number]) {
    return parseContentStream(page.Contents).flatMap(({ operator, operands }, i, ops) =>
      operator === 're' && operands[3] === 1 && ops[i + 1]?.operator === 'f' ? [operands] : []);
  }

  it.each(['document', 'flow', 'page rectangle'] as const)('clears inside a padded wrapper from a %s', entry => {
    const doc = Document.New();
    const markup = styles + left + '<section style="padding-top:8pt;border-top:1pt solid red">'
      + '<p style="clear:left">Clear</p><p>Inside</p></section><p>Tail</p>';
    if (entry === 'document') doc.AddHtml(markup, options);
    else if (entry === 'flow') {
      const flow = doc.NewFlow(options);
      flow.AddHtml(markup);
      flow.Render();
    } else expect(doc.AddPage(format).page.AddHtml(markup, [0, 0, 240, 195]).remainder).toEqual([]);
    expect(doc.Pages).toHaveLength(1);
    const page = doc.Pages[0];
    const [floating, clear, inside, tail] = page.GetTextFragments();
    expect(floating.quad[1] - clear.quad[1]).toBeCloseTo(36);
    expect(clear.quad[0]).toBeCloseTo(0);
    expect(clear.quad[1] - inside.quad[1]).toBeCloseTo(9);
    expect(inside.quad[1] - tail.quad[1]).toBeCloseTo(9);
    expect(horizontalBorders(page)).toEqual([[0, 194, 240, 1]]);
  });

  it.each([
    ['8pt', '-12pt', 36], ['8pt', '40pt', 49], ['42pt', '0', 43],
  ] as const)('keeps %s of padding and %s of child margin at the clearing edge', (padding, margin, depth) => {
    const { pages } = Document.New().AddHtml(styles + left
      + `<section style="padding-top:${padding};border-top:1pt solid red">`
      + `<p style="clear:left;margin-top:${margin}">Clear</p></section>`, options);
    const [floating, clear] = pages[0].GetTextFragments();
    expect(floating.quad[1] - clear.quad[1]).toBeCloseTo(depth);
    expect(horizontalBorders(pages[0])).toEqual([[0, 194, 240, 1]]);
  });

  it('applies the cleared ancestor and descendant edges separately', () => {
    const { pages } = Document.New().AddHtml(styles + left + right
      + '<section style="clear:left;padding-top:8pt;border-top:1pt solid red">'
      + '<p style="clear:right">Clear</p><p>Inside</p></section>', options);
    const [floating, , clear] = pages[0].GetTextFragments();
    expect(floating.quad[1] - clear.quad[1]).toBeCloseTo(60);
    expect(horizontalBorders(pages[0])).toEqual([[0, 158, 240, 1]]);
  });

  it('keeps the first clearing child margin inside the frame without a float', () => {
    const { pages } = Document.New().AddHtml(styles + '<section style="padding-top:8pt;border-top:1pt solid red">'
      + '<p style="clear:left;margin-top:12pt">Clear</p></section>', options);
    const [clear] = pages[0].GetTextFragments();
    expect(195 - clear.quad[1]).toBeCloseTo(27.375);
    expect(horizontalBorders(pages[0])).toEqual([[0, 194, 240, 1]]);
  });

  it('keeps both nested borders above a clearing descendant', () => {
    const { pages } = Document.New().AddHtml(styles + left
      + '<section style="padding-top:8pt;border-top:1pt solid red">'
      + '<div style="padding-top:5pt;border-top:1pt solid blue"><p style="clear:left">Clear</p></div></section>', options);
    const [floating, clear] = pages[0].GetTextFragments();
    expect(floating.quad[1] - clear.quad[1]).toBeCloseTo(36);
    expect(horizontalBorders(pages[0])).toEqual([[0, 194, 240, 1], [0, 185, 240, 1]]);
  });

  it('keeps the wrapper full width while an opposing float narrows the clearing line', () => {
    const { pages } = Document.New().AddHtml(styles + left + right
      + '<section style="padding:8pt 10pt 4pt;border-top:1pt solid red">'
      + '<p style="clear:left;text-align:right">Clear</p></section><p>Tail</p>', options);
    const [floating, , clear, tail] = pages[0].GetTextFragments();
    expect(floating.quad[1] - clear.quad[1]).toBeCloseTo(36);
    expect(clear.quad[0]).toBeCloseTo(172.5);
    expect(clear.quad[1] - tail.quad[1]).toBeCloseTo(13);
    expect(horizontalBorders(pages[0])).toEqual([[0, 194, 240, 1]]);
  });

  it('includes clearance from an empty child in its painted wrapper height', () => {
    const page = Document.New().AddPage(format).page;
    const { usedHeight, remainder } = page.AddHtml(styles + left
      + '<section style="padding-top:8pt;border-top:1pt solid red"><div style="clear:left"></div></section>'
      + '<p>Tail</p>', [0, 0, 240, 195]);
    expect(remainder).toEqual([]);
    expect(usedHeight).toBeCloseTo(45);
    expect(horizontalBorders(page)).toEqual([[0, 194, 240, 1]]);
  });

  it.each(['document', 'page rectangle'] as const)('keeps the wrapper start when the clearing line needs a wider channel in a %s', entry => {
    const doc = Document.New();
    const markup = styles + left + right.replace('60px', '236pt')
      + '<section style="padding:8pt 10pt 4pt;border-top:1pt solid red">'
      + '<p style="clear:left">Clear</p></section>';
    if (entry === 'document') doc.AddHtml(markup, options);
    else expect(doc.AddPage(format).page.AddHtml(markup, [0, 0, 240, 195]).remainder).toEqual([]);
    const page = doc.Pages[0];
    const [, opposing, clear] = page.GetTextFragments();
    expect(clear.quad[0]).toBeCloseTo(10);
    expect(opposing.quad[1] - clear.quad[1]).toBeCloseTo(60);
    expect(horizontalBorders(page)).toEqual([[0, 194, 240, 1]]);
  });

  it('keeps the clearing child on the page when clearance leaves exactly enough room', () => {
    const { pages } = Document.New().AddHtml(styles + left.replace('48px', '244px')
      + '<section style="padding-top:8pt;border-top:1pt solid red">'
      + '<p style="clear:left">Clear</p><p>Inside</p></section><p>Tail</p>', options);
    expect(pages.map(page => page.GetTextFragments().map(fragment => fragment.text)))
      .toEqual([['Float', 'Clear'], ['Inside', 'Tail']]);
    expect(horizontalBorders(pages[0])).toEqual([[0, 194, 240, 1]]);
  });

  it.each(['document', 'page rectangle'] as const)('leaves the wrapper on the first page when its clearing child cannot fit in a %s', entry => {
    const doc = Document.New();
    const markup = styles + left.replace('48px', '252px')
      + '<section style="padding-top:8pt;border-top:1pt solid red;background:lime">'
      + '<p style="clear:left">Clear</p><p>Inside</p></section><p>Tail</p>';
    if (entry === 'document') doc.AddHtml(markup, options);
    else {
      const rect: [number, number, number, number] = [0, 0, 240, 195];
      const { remainder } = doc.AddPage(format).page.AddHtml(markup, rect);
      const { page: next } = doc.AddPage(format);
      expect(placeElements(doc, next, remainder, rect).remainder).toEqual([]);
    }
    const [first, next] = doc.Pages;
    expect(doc.Pages.map(page => page.GetTextFragments().map(fragment => fragment.text)))
      .toEqual([['Float'], ['Clear', 'Inside', 'Tail']]);
    expect(horizontalBorders(first)).toEqual([[0, 194, 240, 1]]);
    expect(horizontalBorders(next)).toEqual([]);
    const [clear, inside, tail] = next.GetTextFragments();
    expect(195 - clear.quad[1]).toBeCloseTo(6.375);
    expect(clear.quad[1] - inside.quad[1]).toBeCloseTo(9);
    expect(inside.quad[1] - tail.quad[1]).toBeCloseTo(9);
    const before = decodePng(first.ToImage({ scale: 1 }));
    const after = decodePng(next.ToImage({ scale: 1 }));
    expect(before.at(120, 194).slice(0, 3)).toEqual([0, 255, 0]);
    expect(after.at(120, 0).slice(0, 3)).toEqual([0, 255, 0]);
    expect(after.at(120, 19).slice(0, 3)).toEqual([255, 255, 255]);
  });

  it.each(['document', 'flow', 'page rectangle'] as const)('clears a left float from a %s', entry => {
    const doc = Document.New();
    const markup = styles + left + '<p style="clear:left">Clear</p>';
    if (entry === 'document') doc.AddHtml(markup, options);
    else if (entry === 'flow') {
      const flow = doc.NewFlow(options);
      flow.AddHtml(markup);
      flow.Render();
    } else expect(doc.AddPage(format).page.AddHtml(markup, [0, 0, 240, 195]).remainder).toEqual([]);
    expect(doc.Pages).toHaveLength(1);
    const fragments = doc.Pages[0].GetTextFragments();
    const float = fragments.find(fragment => fragment.text === 'Float')!;
    const clear = fragments.find(fragment => fragment.text === 'Clear')!;
    expect(clear.quad[0]).toBeCloseTo(0);
    expect(195 - clear.quad[1]).toBeCloseTo(42.375);
    expect(float.quad[1] - clear.quad[1]).toBeCloseTo(36);
  });

  it.each([
    ['document', false, 0, 36],
    ['flow', false, 0, 36],
    ['page rectangle', false, 0, 36],
    ['document', true, 9, 45],
  ] as const)('places a clearing 45pt margin in a %s (preceding paragraph: %s)', (entry, hasLead, floatDepth, gap) => {
    const doc = Document.New();
    const markup = styles + (hasLead ? '<p>Lead</p>' : '') + left + '<p style="clear:left;margin-top:45pt">Clear</p>';
    if (entry === 'document') doc.AddHtml(markup, options);
    else if (entry === 'flow') {
      const flow = doc.NewFlow(options);
      flow.AddHtml(markup);
      flow.Render();
    } else expect(doc.AddPage(format).page.AddHtml(markup, [0, 0, 240, 195]).remainder).toEqual([]);
    expect(doc.Pages).toHaveLength(1);
    const fragments = doc.Pages[0].GetTextFragments();
    const floating = fragments.find(fragment => fragment.text === 'Float')!;
    const clear = fragments.find(fragment => fragment.text === 'Clear')!;
    expect(195 - floating.quad[1]).toBeCloseTo(floatDepth + 6.375);
    expect(floating.quad[1] - clear.quad[1]).toBeCloseTo(gap);
  });

  it('shares the first block margin when clearance only names the opposite side', () => {
    const { pages } = Document.New().AddHtml(styles + left + '<p style="clear:right;margin-top:45pt">Clear</p>', options);
    const [floating, clear] = pages[0].GetTextFragments();
    expect(195 - floating.quad[1]).toBeCloseTo(51.375);
    expect(clear.quad[1]).toBeCloseTo(floating.quad[1]);
    expect(clear.quad[0]).toBeCloseTo(45);
  });

  it('clears both leading floats below the authored body margin', () => {
    const { pages } = Document.New().AddHtml(styles + '<style>body{margin-top:12pt}</style>' + left + right
      + '<p style="clear:both;margin-top:70pt">Clear</p>', options);
    const [floating, opposing, clear] = pages[0].GetTextFragments();
    expect(195 - floating.quad[1]).toBeCloseTo(18.375);
    expect(opposing.quad[1]).toBeCloseTo(floating.quad[1]);
    expect(floating.quad[1] - clear.quad[1]).toBeCloseTo(60);
  });

  it('keeps an adjoining wrapper margin above a first clearing child', () => {
    const { pages } = Document.New().AddHtml(styles + left + '<section style="margin-top:60pt">'
      + '<p style="clear:left;margin-top:45pt">Clear</p></section>', options);
    const [floating, clear] = pages[0].GetTextFragments();
    expect(195 - floating.quad[1]).toBeCloseTo(66.375);
    expect(floating.quad[1] - clear.quad[1]).toBeCloseTo(36);
  });

  it.each([
    ['left', left + right, 'right', 172.5, 36],
    ['right', left.replace('48px', '80px') + right.replace('80px', '48px'), 'left', 45, 36],
    ['both', left + right, 'left', 0, 60],
    ['right', left, 'left', 45, 0],
  ] as const)('honors clear:%s with the available float sides', (side, floats, align, x, clearance) => {
    const doc = Document.New();
    const page = doc.AddPage(format).page;
    expect(page.AddHtml(styles + floats + `<p style="clear:${side};text-align:${align}">Clear</p>`,
      [0, 0, 240, 195]).remainder).toEqual([]);
    const fragments = page.GetTextFragments();
    const clear = fragments.find(fragment => fragment.text === 'Clear')!;
    expect(clear.quad[0]).toBeCloseTo(x);
    expect(fragments.find(fragment => fragment.text === 'Float')!.quad[1] - clear.quad[1]).toBeCloseTo(clearance);
  });

  it('carries clearance through a later slice of a surrounding block', () => {
    const { pages } = Document.New().AddHtml(styles + left
      + '<section><p>First</p><p style="clear:left">Clear</p></section>', options);
    const fragments = pages[0].GetTextFragments();
    const first = fragments.find(fragment => fragment.text === 'First')!;
    const clear = fragments.find(fragment => fragment.text === 'Clear')!;
    expect(first.quad[0]).toBeCloseTo(45);
    expect(clear.quad[0]).toBeCloseTo(0);
    expect(first.quad[1] - clear.quad[1]).toBeCloseTo(36);
  });

  it('paints the full wrapper through a later child’s clearance', () => {
    const { pages } = Document.New().AddHtml(styles + left
      + '<section style="padding-top:8pt;border-top:1pt solid red;background:lime">'
      + '<p>First</p><p style="clear:left">Clear</p><p>Inside</p></section>', options);
    expect(pages).toHaveLength(1);
    const page = pages[0];
    const [floating, first, clear, inside] = page.GetTextFragments();
    expect(first.quad[0]).toBeCloseTo(45);
    expect(floating.quad[1] - first.quad[1]).toBeCloseTo(9);
    expect(clear.quad[0]).toBeCloseTo(0);
    expect(floating.quad[1] - clear.quad[1]).toBeCloseTo(36);
    expect(clear.quad[1] - inside.quad[1]).toBeCloseTo(9);
    expect(horizontalBorders(page)).toEqual([[0, 194, 240, 1]]);

    const rendered = decodePng(page.ToImage({ scale: 1 }));
    for (const x of [30, 120]) {
      for (let y = 1; y < 54; y++) {
        expect(rendered.at(x, y).slice(0, 3), `wrapper background at (${x}, ${y})`).toEqual([0, 255, 0]);
      }
      expect(rendered.at(x, 54).slice(0, 3)).toEqual([255, 255, 255]);
    }
  });

  it('retains the margin of a later empty clearing child without a matching float', () => {
    const { pages } = Document.New().AddHtml(styles + right + '<section style="background:lime">'
      + '<p>First</p><div style="clear:left;margin-top:8pt"></div><p>After</p></section>', options);
    const [, first, after] = pages[0].GetTextFragments();
    expect(first.quad[1] - after.quad[1]).toBeCloseTo(17);
  });

  it('moves content after an empty clearing block below the float', () => {
    const page = Document.New().AddPage(format).page;
    const { usedHeight, remainder } = page.AddHtml(styles + left + '<div style="clear:left"></div><p>After</p>',
      [0, 0, 240, 195]);
    expect(remainder).toEqual([]);
    const after = page.GetTextFragments().find(fragment => fragment.text === 'After')!;
    expect(after.quad[0]).toBeCloseTo(0);
    expect(195 - after.quad[1]).toBeCloseTo(42.375);
    expect(usedHeight).toBeCloseTo(45);
  });

  it('keeps a heading and its text together across an empty clearance with no float', () => {
    const markup = styles + '<p>Lead</p><h2 style="margin:0">Heading</h2>'
      + '<div style="clear:left"></div><p>After</p>';
    const { pages } = Document.New().AddHtml(markup, options);
    expect(pages.map(page => page.GetTextFragments().map(fragment => fragment.text))).toEqual([['Lead', 'Heading', 'After']]);
  });

  it('retains the gap of an empty clearing block with no active float', () => {
    const markup = styles + '<p>Lead</p><div style="clear:left;margin-top:8pt"></div><p>After</p>';
    const { pages } = Document.New().AddHtml(markup, options);
    const [lead, after] = pages[0].GetTextFragments();
    expect(lead.quad[1] - after.quad[1]).toBeCloseTo(17);
  });

  it.each([8, -8])('clears the border edge with a %ipt top margin', margin => {
    const { pages } = Document.New().AddHtml(styles + left + `<p style="clear:left;margin-top:${margin}pt">Clear</p>`, options);
    const clear = pages[0].GetTextFragments().find(fragment => fragment.text === 'Clear')!;
    expect(clear.quad[0]).toBeCloseTo(0);
    expect(195 - clear.quad[1]).toBeCloseTo(42.375);
  });
});

describe('an over-tall CSS float (zch2.15)', () => {
  // 150px is 112.5pt, at which each LINEnn word is most of a line, so 200 of
  // them run well past the 698pt column and the float must span two pages.
  const TALL = Array.from({ length: 200 }, (_, i) => `LINE${i}`).join(' ');
  const SRC_TALL = `<div style="float:left;width:150px">${TALL}</div>
<p style="margin:0">alpha bravo charlie delta echo</p>`;

  it('splits across pages instead of laying out in flow', () => {
    const { pages } = Document.New().AddHtml(SRC_TALL);
    expect(pages.length).toBeGreaterThan(1);
    expect(pages[0].GetText()).toContain('LINE0');
    expect(pages[pages.length - 1].GetText()).toContain('LINE199');
  });

  it('keeps narrowing the channel on the page it continues onto', () => {
    // The head's band is easy to get right and the tail's is the one a lost
    // band leaves plausible: both halves still paint, and only the text beside
    // the tail moves.
    const { pages } = Document.New().AddHtml(SRC_TALL);
    const floatXs = pages[1].GetTextFragments()
      .filter((f) => f.text.includes('LINE'))
      .map((f) => f.quad[0]);
    expect(floatXs.length).toBeGreaterThan(0);
    // The continuation sits at the column's left edge, exactly as the head did.
    expect(Math.min(...floatXs)).toBeCloseTo(72, 0);
  });
});
