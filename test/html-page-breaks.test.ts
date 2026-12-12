import { describe, expect, it } from 'vitest';
import { parseContentStream } from '../src/content.js';
import { Document } from '../src/document.js';
import { placeElements } from '../src/flowplace.js';
import { PageFormat } from '../src/pageformat.js';
import type { Page } from '../src/page.js';
import { decodePng } from './helpers/decode-png.js';

const format = PageFormat.custom(658, 842);
const rect: [number, number, number, number] = [90, 72, 478, 698];
const text = (page: Page) => page.GetText().trim().replace(/\s+/g, ' ');

const gridTrackPrint = PageFormat.custom(240, 150);
const noMargins = { marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0 };
const gridTrackHtml = (lines: string, right: string, rows = '') =>
  '<style>body,p{margin:0;font:10pt/12pt monospace}</style><p>Lead</p>'
  + `<div style="display:grid;grid-template-columns:repeat(2,90pt);gap:8pt;${rows}">`
  + `<div style="grid-row:span 2">${Array.from(lines, line => `<p>${line}</p>`).join('')}</div>`
  + `<p>${right}</p><p style="break-before:page;margin-top:8pt">Break</p></div><p>Tail</p>`;
const wrapGridTrack = (html: string, start: string, end: string) => html
  .replace('<div style="display:grid', `${start}<div style="display:grid`)
  .replace('</div><p>Tail', `</div>${end}<p>Tail`);
const pageWords = (page: Page) => text(page).split(' ').sort().join(' ');

const filing = `<!doctype html><p>Cover</p>
<p Style='page-break-before:always'>
<hr size="3" style="color:#999" width="100%" align="center">
<h5 align="left"><a href="#toc">Table of Contents</a></h5>
<p id="toc">Section</p>`;

describe('HTML print page breaks', () => {
  it.each(['document', 'flow', 'page rectangle'] as const)('keeps the collapsed author margin at the start of a %s', entry => {
    const markup = '<style>html,body,p{margin:0;font:10pt/12pt monospace}'
      + '.outer{margin-top:8pt}.inner{margin-top:var(--top,12pt)}</style>'
      + '<div class="outer"><p class="inner">First</p></div>';
    const baseline = (html: string) => {
      const doc = Document.New();
      if (entry === 'document') doc.AddHtml(html, { format: gridTrackPrint, ...noMargins });
      else if (entry === 'flow') {
        const flow = doc.NewFlow({ format: gridTrackPrint, ...noMargins });
        flow.AddHtml(html);
        flow.Render();
      } else {
        doc.AddPage(gridTrackPrint).page.AddHtml(html, [0, 0, 240, 150]);
      }
      expect(doc.Pages.map(text)).toEqual(['First']);
      return doc.Pages[0].GetTextFragments()[0].quad[1];
    };
    expect(baseline(markup.replace('8pt', '0').replace('12pt)', '0)')) - baseline(markup)).toBeCloseTo(12);
  });

  it.each([
    ['natural break', 'line-height:132pt', '', 0],
    ['forced break', 'line-height:12pt', 'break-before:page;', 12],
  ] as const)('places the top margin after a %s', (_kind, spacer, breakBefore, margin) => {
    const doc = Document.New();
    doc.AddHtml('<style>html,body,p{margin:0;font:10pt/12pt monospace}</style><p>Before</p>'
      + `<div style="${spacer}">Spacer</div><p style="${breakBefore}margin-top:12pt">After</p>`,
    { format: gridTrackPrint, ...noMargins });
    expect(doc.Pages.map(text)).toEqual(['Before Spacer', 'After']);
    const before = doc.Pages[0].GetTextFragments().find(fragment => fragment.text === 'Before')!;
    const after = doc.Pages[1].GetTextFragments()[0];
    expect(before.quad[1] - after.quad[1]).toBeCloseTo(margin);
  });

  it.each(['document', 'page rectangle'] as const)('spends an oversized initial margin only once in a %s', entry => {
    const doc = Document.New();
    const html = '<style>html,body,p{margin:0;font:10pt/12pt monospace}</style><p style="margin-top:225pt">After</p>';
    if (entry === 'document') {
      doc.AddHtml(html, { format: gridTrackPrint, ...noMargins, onPage: (_page, index) => {
        if (index >= 2) throw new Error('The initial margin repeated after a page advance');
      } });
    } else {
      const printRect: [number, number, number, number] = [0, 0, 240, 150];
      const first = doc.AddPage(gridTrackPrint).page.AddHtml(html, printRect);
      const second = doc.AddPage(gridTrackPrint).page;
      expect(placeElements(doc, second, first.remainder, printRect).remainder).toEqual([]);
    }
    expect(doc.Pages.map(text)).toEqual(['', 'After']);
  });

  it('starts the filing backlink on a new page after an implicitly closed paragraph', () => {
    // Chrome 152.0.7977.54 at 658 × 842pt, 90pt side and 72pt top/bottom
    // margins, prints Cover on page one and the backlink at 111.75pt on page two.
    const doc = Document.New();
    const result = doc.AddHtml(filing, {
      format, marginLeft: 90, marginRight: 90, marginTop: 72, marginBottom: 72,
    });
    expect(result.pages.map(text)).toEqual(['Cover', 'Table of Contents Section']);
    const backlink = result.pages[1].GetTextFragments().find((fragment) => fragment.text === 'Table of Contents');
    expect(backlink).toBeDefined();
    expect(format.height - backlink!.quad[1]).toBeLessThan(120);
    expect(result.unsupported.some((entry) => entry.property === 'page-break-before')).toBe(false);
  });

  it('cascades break-before and its legacy alias in the same nested block', () => {
    // Chrome prints Before on page one and After NoBreak on page two.
    const doc = Document.New();
    const result = doc.AddHtml(`
      <style>@media print { .section { break-before: var(--break) } }</style>
      <section style="position:relative;left:1pt;border:1px solid">
        <p>Before</p><p class="section" style="--break:page">After</p>
        <p style="page-break-before:always;break-before:auto">NoBreak</p>
      </section>`, { format });
    expect(result.pages.map(text)).toEqual(['Before', 'After NoBreak']);
    expect(result.unsupported).toEqual([]);
  });

  it.each(['document', 'page rectangle'] as const)('keeps the following margin at a forced break in a %s', (entry) => {
    const doc = Document.New();
    const markup = '<style>body,p{margin:0;font:10pt/12pt serif}</style>'
      + '<p style="margin-bottom:27pt">Before</p>'
      + '<p style="break-before:page;margin-top:12pt">After</p>';
    if (entry === 'document') {
      doc.AddHtml(markup, { format, marginLeft: 90, marginRight: 90, marginTop: 72, marginBottom: 72 });
    } else {
      const { page: first } = doc.AddPage(format);
      const { remainder } = first.AddHtml(markup, rect);
      const { page: second } = doc.AddPage(format);
      expect(placeElements(doc, second, remainder, rect).remainder).toEqual([]);
    }

    expect(doc.Pages.map(text)).toEqual(['Before', 'After']);
    const [before, after] = doc.Pages.map(page => page.GetTextFragments()[0].quad[1]);
    expect(before - after).toBeCloseTo(12);
  });

  it('uses the top margin of an HTML float after a forced break', () => {
    const doc = Document.New();
    doc.AddHtml('<style>body,p{margin:0;font:10pt/12pt serif}</style><p>Before</p>'
      + '<p style="break-before:page"></p>'
      + '<div style="float:left;margin-top:12pt;margin-right:20pt">After</div>', { format });
    expect(doc.Pages.map(text)).toEqual(['Before', 'After']);
    const [before, after] = doc.Pages.map(page => page.GetTextFragments()[0].quad[1]);
    expect(before - after).toBeCloseTo(12);
  });

  it.each(['document', 'flow', 'page rectangle'] as const)('reserves an initial float’s top margin in a %s', entry => {
    const print = PageFormat.custom(240, 195);
    const render = (marginTop: number) => {
      const doc = Document.New();
      const html = '<style>html,body,p{margin:0;font:10px/12px monospace}</style>'
        + `<div style="float:left;margin-top:${marginTop}px">Float</div><p>After</p><p>Side</p><p>Below</p>`;
      if (entry === 'document') doc.AddHtml(html, { format: print, ...noMargins });
      else if (entry === 'flow') {
        const flow = doc.NewFlow({ format: print, ...noMargins });
        flow.AddHtml(html);
        flow.Render();
      } else doc.AddPage(print).page.AddHtml(html, [0, 0, print.width, print.height]);
      expect(doc.Pages).toHaveLength(1);
      const fragments = doc.Pages[0].GetTextFragments();
      return (word: string) => fragments.find(fragment => fragment.text === word)!.quad;
    };
    const normal = render(0);
    const spaced = render(12);
    // Chrome keeps the first in-flow baseline beside the float's margin box.
    expect(normal('Float')[1] - spaced('Float')[1]).toBeCloseTo(9);
    expect(spaced('After')[1]).toBeCloseTo(normal('After')[1]);
    expect(spaced('After')[0]).toBeCloseTo(normal('After')[0]);
    expect(normal('Side')[0]).toBeCloseTo(0);
    expect(spaced('Side')[0]).toBeGreaterThan(0);
    expect(spaced('Below')[0]).toBeCloseTo(0);
  });

  describe('the collapsed margin beside initial floats', () => {
    const styles = '<style>html,body,p{margin:0;font:10pt/12pt monospace}</style>';
    const float = '<div style="float:left;width:60pt;height:37pt;margin-right:8pt">Float</div>';
    const paragraphs = '<p style="margin-top:8pt">A</p><p>Tail</p>';
    const options = { format: gridTrackPrint, ...noMargins };

    it.each([
      ['document', false], ['document', true], ['flow', true], ['page rectangle', false], ['page rectangle', true],
    ] as const)('shares the paragraph margin in a %s with author break %s', (entry, breaks) => {
      const doc = Document.New();
      const html = styles + float + (breaks ? paragraphs.replace('margin-top:', 'break-before:page;margin-top:') : paragraphs);
      if (entry === 'document') doc.AddHtml(html, options);
      else if (entry === 'flow') {
        const flow = doc.NewFlow({ ...options, format: PageFormat.custom(500, 150), columns: 2, columnGap: 20 });
        flow.AddHtml(html);
        flow.Render();
      } else expect(doc.AddPage(gridTrackPrint).page.AddHtml(html, [0, 0, 240, 150]).remainder).toEqual([]);
      expect(doc.Pages.map(pageWords)).toEqual(['A Float Tail']);
      const [floating, a, tail] = doc.Pages[0].GetTextFragments();
      expect(150 - a.quad[1]).toBeCloseTo(16.625);
      expect(floating.quad[1]).toBeCloseTo(a.quad[1]);
      expect(a.quad[0]).toBeCloseTo(68);
      expect(a.quad[1] - tail.quad[1]).toBeCloseTo(12);
    });

    it.each([
      [8, 5], [-8, 0], [8, -5],
    ])('applies the %ipt shared margin and %ipt independent float margin', (margin, floatMargin) => {
      const { pages } = Document.New().AddHtml(styles + float.replace('height:37pt', `height:37pt;margin-top:${floatMargin}pt`)
        + paragraphs.replace('8pt', `${margin}pt`), options);
      expect(pages.map(pageWords)).toEqual(['A Float Tail']);
      const [floating, a, tail] = pages[0].GetTextFragments();
      expect(150 - a.quad[1]).toBeCloseTo(8.625 + margin);
      expect(a.quad[1] - floating.quad[1]).toBeCloseTo(floatMargin);
      expect(a.quad[1] - tail.quad[1]).toBeCloseTo(12);
    });

    it.each([
      ['leading floats on both sides', float + '<div style="float:right;width:60pt;height:42pt">Right</div>' + paragraphs, 8],
      ['an ancestor with a larger margin', '<style>body{margin-top:12pt}</style>' + float + paragraphs, 12],
      ['a wrapper around the float alone', '<section>' + float + '</section>' + paragraphs, 8],
      ['an empty block between float and paragraph', float + '<div style="margin-top:5pt"></div>' + paragraphs, 8],
    ] as const)('resolves the shared position with %s', (_case, markup, margin) => {
      const { pages } = Document.New().AddHtml(styles + markup, options);
      expect(pages).toHaveLength(1);
      const fragments = pages[0].GetTextFragments().filter(fragment => fragment.text !== 'Tail');
      expect(fragments.length).toBeGreaterThanOrEqual(2);
      for (const fragment of fragments) expect(150 - fragment.quad[1]).toBeCloseTo(8.625 + margin);
    });

    it('retains the top margin on each page when an intervening empty block keeps the break', () => {
      const { pages } = Document.New().AddHtml(styles + float + '<div></div>'
        + paragraphs.replace('margin-top:', 'break-before:page;margin-top:'), options);
      expect(pages.map(pageWords)).toEqual(['Float', 'A Tail']);
      expect(150 - pages[0].GetTextFragments()[0].quad[1]).toBeCloseTo(16.625);
      expect(150 - pages[1].GetTextFragments()[0].quad[1]).toBeCloseTo(16.625);
    });

    it.each([
      ['flex', 'document'], ['grid', 'document'], ['grid', 'flow'], ['grid', 'page rectangle'],
    ] as const)('shares the margin when a %s fits in the initial float channel in a %s', (display, entry) => {
      const doc = Document.New();
      const html = styles + float + `<section style="display:${display};margin-top:8pt"><p>A</p></section><p>Tail</p>`;
      if (entry === 'document') doc.AddHtml(html, options);
      else if (entry === 'flow') {
        const flow = doc.NewFlow(options);
        flow.AddHtml(html);
        flow.Render();
      } else expect(doc.AddPage(gridTrackPrint).page.AddHtml(html, [0, 0, 240, 150]).remainder).toEqual([]);
      const pages = doc.Pages;
      expect(pages.map(pageWords)).toEqual(['A Float Tail']);
      const [floating, a, tail] = pages[0].GetTextFragments();
      expect(150 - a.quad[1]).toBeCloseTo(16.625);
      expect(floating.quad[1]).toBeCloseTo(a.quad[1]);
      expect(a.quad[0]).toBeCloseTo(68);
      expect(tail.quad[0]).toBeCloseTo(68);
      expect(a.quad[1] - tail.quad[1]).toBeCloseTo(12);
    });

    it('sizes flexible grid tracks to the available float channel', () => {
      const { pages } = Document.New().AddHtml(styles + float
        + '<section style="display:grid;grid-template-columns:1fr 1fr;margin-top:8pt"><p>A</p><p>B</p></section>', options);
      expect(pages.map(pageWords)).toEqual(['A B Float']);
      const [floating, a, b] = pages[0].GetTextFragments();
      expect(a.quad[0]).toBeCloseTo(68);
      expect(b.quad[0]).toBeCloseTo(154);
      expect(a.quad[1]).toBeCloseTo(floating.quad[1]);
      expect(b.quad[1]).toBeCloseTo(a.quad[1]);
    });

    it('places a grid with a wider declared width below the float', () => {
      const { pages } = Document.New().AddHtml(styles + float
        + '<section style="display:grid;width:200pt;margin-top:8pt"><p>A</p></section><p>Tail</p>', options);
      expect(pages.map(pageWords)).toEqual(['A Float Tail']);
      const [floating, a, tail] = pages[0].GetTextFragments();
      expect(150 - floating.quad[1]).toBeCloseTo(8.625);
      expect(floating.quad[1] - a.quad[1]).toBeCloseTo(37);
      expect(a.quad[0]).toBeCloseTo(0);
      expect(tail.quad[0]).toBeCloseTo(0);
    });

    it('keeps the paragraph gap when HTML is added after in-flow content', () => {
      const doc = Document.New();
      const flow = doc.NewFlow(options);
      flow.AddParagraph('Lead', { font: 'Courier', fontSize: 10, leading: 12 });
      flow.AddHtml(styles + float + paragraphs);
      const [page] = flow.Render();
      const floating = page.GetTextFragments().find(fragment => fragment.text === 'Float')!;
      const a = page.GetTextFragments().find(fragment => fragment.text === 'A')!;
      expect(floating.quad[1] - a.quad[1]).toBeCloseTo(8);
    });
  });

  it('moves a float to the next page when the retained margin leaves too little room', () => {
    const doc = Document.New();
    const { pages, skipped } = doc.AddHtml('<style>body,p{margin:0;font:10pt/12pt serif}</style>'
      + '<p>Before</p><p style="break-before:page"></p>'
      + '<div style="float:left;margin-top:85pt">After</div>', {
      format: PageFormat.custom(180, 90), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
    });
    expect(pages.map(text)).toEqual(['Before', '', 'After']);
    expect(skipped.some(entry => entry.construct === 'float')).toBe(false);
  });

  it('drops native Flow spacing at a page start after an HTML break', () => {
    const doc = Document.New();
    const flow = doc.NewFlow({ format });
    flow.AddParagraph('Before');
    flow.AddHtml('<p style="break-before:page"></p>');
    flow.AddParagraph('After', { spaceBefore: 12 });
    const [before, after] = flow.Render().map(page => page.GetTextFragments()[0].quad[1]);
    expect(before - after).toBeCloseTo(0);
  });

  it('discards the preceding margin when a first child forces the page break', () => {
    const doc = Document.New();
    doc.AddHtml('<style>body,p{margin:0;font:10pt/12pt serif}</style>'
      + '<p style="margin-bottom:20pt">Before</p>'
      + '<div><p style="break-before:page;margin-top:12pt">After</p></div>', { format });
    expect(doc.Pages.map(text)).toEqual(['Before', 'After']);
    const [before, after] = doc.Pages.map(page => page.GetTextFragments()[0].quad[1]);
    expect(before - after).toBeCloseTo(12);
  });

  it('discards a skipped block’s margin when the following block forces a break', () => {
    const doc = Document.New();
    doc.AddHtml('<style>body,p{margin:0;font:10pt/12pt serif}</style><p>Before</p>'
      + '<p style="margin-top:30pt"><img src="missing"></p>'
      + '<p style="break-before:page;margin-top:12pt">After</p>', { format });
    expect(doc.Pages.map(text)).toEqual(['Before', 'After']);
    const [before, after] = doc.Pages.map(page => page.GetTextFragments()[0].quad[1]);
    expect(before - after).toBeCloseTo(12);
  });

  it('moves a positioned group when its first child forces a break', () => {
    const doc = Document.New();
    doc.AddHtml('<style>body,p{margin:0;font:10pt/12pt serif}</style>'
      + '<p style="margin-bottom:20pt">Before</p><div style="position:relative;z-index:1">'
      + '<p style="break-before:page;margin-top:12pt">After</p></div>', { format });
    expect(doc.Pages.map(text)).toEqual(['Before', 'After']);
    const [before, after] = doc.Pages.map(page => page.GetTextFragments()[0].quad[1]);
    expect(before - after).toBeCloseTo(12);
  });

  it('keeps the first child margin inside a moved positioned frame', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml('<style>body,p{margin:0;font:10pt/12pt monospace}</style><p>Lead</p>'
      + '<div style="position:relative;z-index:0;padding:8pt;border:2pt solid">'
      + '<p style="break-before:page;margin-top:8pt">After</p></div>', { format });
    expect(pages.map(text)).toEqual(['Lead', 'After']);
    expect(pages[0].GetTextFragments()[0].quad[1] - pages[1].GetTextFragments()[0].quad[1]).toBeCloseTo(18);
  });

  it('keeps the in-flow position and static anchors of a split positioned group', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml('<style>body,p{margin:0;font:10pt/12pt monospace}</style><p>Lead</p>'
      + '<div style="position:relative;z-index:0;left:15pt;top:3pt;width:140pt;padding:8pt 10pt 6pt;border:2pt solid">'
      + '<p>Before</p><p style="position:absolute;top:0;right:0">TOP</p>'
      + '<p style="break-before:page;margin-top:8pt">After</p>'
      + '<p style="position:absolute;right:0">STATIC</p><p>Last</p></div><p>Tail</p>', {
      format, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
    });
    const first = pages[0].GetTextFragments();
    expect(first.map(f => f.text).sort()).toEqual(['Before', 'Lead', 'TOP']);
    const second = pages[1].GetTextFragments();
    expect(second.map(f => f.text).sort()).toEqual(['After', 'Last', 'STATIC', 'Tail']);
    const before = first.find(f => f.text === 'Before')!;
    const lead = first.find(f => f.text === 'Lead')!;
    const after = second.find(f => f.text === 'After')!;
    const last = second.find(f => f.text === 'Last')!;
    const anchored = second.find(f => f.text === 'STATIC')!;
    const tail = second.find(f => f.text === 'Tail')!;
    expect(before.quad[0]).toBeCloseTo(27);
    expect(after.quad[0]).toBeCloseTo(27);
    expect(lead.quad[1] - after.quad[1]).toBeCloseTo(11);
    expect(last.quad[1]).toBeCloseTo(anchored.quad[1]);
    expect(last.quad[1] - tail.quad[1]).toBeCloseTo(17);
  });

  it('continues a nested positioned group on the first column of the next page', () => {
    const doc = Document.New();
    const flow = doc.NewFlow({ format, columns: 2, columnGap: 12 });
    flow.AddHtml('<style>body,p{margin:0;font:10pt/12pt monospace}</style>'
      + '<div style="position:relative;z-index:1;left:10pt"><p>First</p>'
      + '<div style="position:relative;z-index:1;left:5pt"><p>Inside</p>'
      + '<p style="page-break-before:always">Second</p></div></div>');
    const pages = flow.Render();
    expect(pages.map(text)).toEqual(['First Inside', 'Second']);
    expect(pages[1].GetTextFragments()[0].quad[0]).toBeCloseTo(pages[0].GetTextFragments()[1].quad[0]);
  });

  it('keeps a trailing break in an in-flow group in the rectangle remainder', () => {
    const doc = Document.New();
    const { page: first } = doc.AddPage(format);
    const { remainder } = first.AddHtml('<div style="position:relative;z-index:0;border-bottom:3pt solid">'
      + '<p>Before</p><div style="break-before:page"></div></div><p>After</p>', rect);
    expect(text(first)).toBe('Before');
    const { page: second } = doc.AddPage(format);
    expect(placeElements(doc, second, remainder, rect).remainder).toEqual([]);
    expect(text(second)).toBe('After');
  });

  it('can place a pending absolute child on an empty continuation', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml('<div style="position:relative;z-index:0">'
      + '<p>Before</p><div style="break-before:page"></div>'
      + '<p style="position:absolute;right:4pt;margin:0">Absolute</p></div><p>After</p>', { format });
    expect(text(pages[0])).toBe('Before');
    expect(pages[1].GetTextFragments().map(f => f.text).sort()).toEqual(['Absolute', 'After']);
  });

  it.each([0, 5])('anchors a bottom inset of %ipt to the last forced fragment', (bottom) => {
    // Chrome 158.0.8127.108, on 240 by 150 pt paper with zero margins.
    const doc = Document.New();
    const { pages } = doc.AddHtml('<style>body,p{margin:0;font:10pt/12pt monospace}</style><p>Lead</p>'
      + '<section style="position:relative;z-index:0;width:180pt;padding:6pt 8pt 10pt 12pt;border:2pt solid">'
      + `<span style="position:absolute;bottom:${bottom}pt;right:4pt;width:24pt">End</span>`
      + '<p>A</p><p style="break-before:page">B</p>'
      + '<span style="position:absolute;top:0;right:4pt;width:24pt">Top</span>'
      + '<p style="break-before:page">C</p>'
      + '<span style="position:absolute;right:56pt;width:24pt">Auto</span></section><p>Tail</p>',
    { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A Lead Top', 'B', 'Auto C End Tail']);
    const last = pages[2].GetTextFragments();
    const end = last.find(fragment => fragment.text === 'End')!;
    const auto = last.find(fragment => fragment.text === 'Auto')!;
    const line = last.find(fragment => fragment.text === 'C')!;
    const tail = last.find(fragment => fragment.text === 'Tail')!;
    expect(end.quad[0]).toBeCloseTo(174);
    expect(end.quad[1] - tail.quad[1]).toBeCloseTo(14 + bottom);
    expect(line.quad[1] - auto.quad[1]).toBeCloseTo(12);
  });

  it('keeps the trailing empty break margin before the ending padding and border', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml('<style>body,p{margin:0;font:10pt/12pt monospace}</style><p>Lead</p>'
      + '<section style="position:relative;z-index:0;width:180pt;padding:6pt 8pt 10pt 12pt;border:2pt solid">'
      + '<p>A</p><div style="break-before:page;margin-top:14pt"></div>'
      + '<span style="position:absolute;bottom:0;right:4pt;width:24pt">End</span>'
      + '<span style="position:absolute;right:56pt;width:24pt">Auto</span></section><p>Tail</p>',
    { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A Lead', 'Auto End Tail']);
    const first = pages[0].GetTextFragments();
    const last = pages[1].GetTextFragments();
    const lead = first.find(fragment => fragment.text === 'Lead')!;
    const end = last.find(fragment => fragment.text === 'End')!;
    const auto = last.find(fragment => fragment.text === 'Auto')!;
    const tail = last.find(fragment => fragment.text === 'Tail')!;
    expect(lead.quad[1] - tail.quad[1]).toBeCloseTo(26);
    expect(end.quad[1] - tail.quad[1]).toBeCloseTo(14);
    expect(lead.quad[1] - auto.quad[1]).toBeCloseTo(14);
  });

  it.each([
    { inset: 'bottom:30pt;right:4pt', page: 0, x: 152, top: 120 },
    { inset: 'bottom:25%;right:4pt', decorated: true, page: 0, x: 174, top: 120.5 },
    { inset: 'top:90%;right:4pt', decorated: true, page: 1, x: 174, top: 6.2 },
    { inset: 'bottom:0', page: 1, x: 18, top: 0 },
    { inset: 'bottom:30pt;right:4pt', three: true, page: 1, x: 152, top: 120 },
    { inset: 'bottom:30pt;right:4pt', nested: true, page: 0, x: 152, top: 120 },
  ])('resolves $inset on forced fragment $page (three: $three, nested: $nested)',
    ({ inset, decorated, three, nested, page, x, top }) => {
      // Chrome 159 on 240 by 150 pt paper. Use layout coordinates to avoid
      // differences in border rounding and font metrics in Chromium's PDF.
      const owner = decorated ? 'padding:6pt 8pt 10pt 12pt;border:2pt solid' : '';
      const child = `<span style="position:absolute;${inset};width:24pt">End</span>`;
      const html = '<style>html,body,p{margin:0;font:10pt/12pt monospace}</style>'
        + (decorated ? '<p>Lead</p>' : '') + `<section style="position:relative;z-index:0;width:180pt;${owner}">`
        + (inset === 'bottom:0' ? `<p>XXX ${child}</p>` : child)
        + (nested ? '<div style="position:relative;z-index:0">' : '')
        + '<p>A</p><p style="break-before:page">B</p>'
        + (three ? '<p style="break-before:page">C</p>' : '')
        + (nested ? '</div>' : '') + '</section><p>Tail</p>';
      const doc = Document.New();
      const { pages } = doc.AddHtml(html, { format: gridTrackPrint, ...noMargins });
      expect(pages).toHaveLength(three ? 3 : 2);
      const fragments = pages.map(p => p.GetTextFragments());
      expect(fragments.map(list => list.filter(f => f.text === 'End').length)).toEqual(
        pages.map((_, i) => Number(i === page)));
      const end = fragments[page].find(f => f.text === 'End')!;
      const a = fragments[0].find(f => f.text === 'A')!;
      const firstLineTop = decorated ? 20 : inset === 'bottom:0' ? 12 : 0;
      expect(end.quad[0]).toBeCloseTo(x);
      expect(a.quad[1] + firstLineTop - end.quad[1]).toBeCloseTo(top);
    });

  it('paints resolved insets into an earlier caller-owned rect with its stacking order and transform', () => {
    const doc = Document.New();
    const first = doc.AddPage(gridTrackPrint).page;
    const second = doc.AddPage(gridTrackPrint).page;
    const html = '<style>html,body,p{margin:0;font:10pt/12pt monospace}</style>'
      + '<section style="position:relative;z-index:0;transform:translateX(10pt);width:180pt;background:red">'
      + '<a href="https://example.com" style="position:absolute;z-index:-1;bottom:30pt;right:4pt;width:24pt">End</a>'
      + '<p>A</p><p style="break-before:page">B</p></section><p>Tail</p>';
    const { remainder } = first.AddHtml(html, [8, 10, 224, 120]);
    expect(text(first)).toBe('A');
    expect(placeElements(doc, second, remainder, [16, 20, 208, 110]).remainder).toEqual([]);
    const [end, a] = first.GetTextFragments();
    expect([end.text, a.text]).toEqual(['End', 'A']);
    expect(end.quad[0]).toBeCloseTo(170);
    expect(a.quad[1] - end.quad[1]).toBeCloseTo(90);
    expect(first.Annotations).toHaveLength(1);
    expect(first.Annotations[0].Rect?.[0]).toBeCloseTo(170);
    expect(pageWords(second)).toBe('B Tail');
  });

  it.each(['flex', 'grid'])('retains the new page margin when the first %s item breaks', (display) => {
    const doc = Document.New();
    const { pages } = doc.AddHtml('<style>body,p{margin:0;font:10pt/12pt monospace}</style>'
      + '<p style="margin-bottom:20pt">Lead</p>'
      + `<div style="display:${display};margin-top:4pt"><section><p style="break-before:page;margin-top:8pt">A</p>`
      + '</section></div>', { format });
    expect(pages.map(text)).toEqual(['Lead', 'A']);
    expect(pages[0].GetTextFragments()[0].quad[1] - pages[1].GetTextFragments()[0].quad[1]).toBeCloseTo(12);
  });

  it('keeps the item margin and drops the flex gap at a nested leading break', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml('<style>body,p{margin:0;font:10pt/12pt monospace}</style>'
      + '<div style="display:flex;flex-direction:column;gap:18pt"><p>A</p>'
      + '<section style="margin-top:6pt"><p style="break-before:page">B</p></section></div>', { format });
    expect(pages.map(text)).toEqual(['A', 'B']);
    expect(pages[0].GetTextFragments()[0].quad[1] - pages[1].GetTextFragments()[0].quad[1]).toBeCloseTo(6);
  });

  it.each([
    ['display:flex;gap:6pt', '<p>A</p><p style="break-before:page">B</p><p>C</p>', ['Lead', 'A B C Tail']],
    ['display:flex;flex-direction:column;gap:6pt', '<p>A</p><p style="break-before:page">B</p><p>C</p>',
      ['Lead A', 'B C Tail']],
    ['display:flex;flex-wrap:wrap;width:200pt;gap:6pt', '<p style="width:93pt">A</p><p style="width:93pt">B</p>'
      + '<p style="width:93pt">C</p><p style="width:93pt;page-break-before:always">D</p>', ['Lead A B', 'C D Tail']],
    ['display:grid;grid-template-columns:repeat(2,90pt);gap:8pt',
      '<p>A</p><p>B</p><p>C</p><p style="break-before:page">D</p>', ['Lead A B', 'C D Tail']],
    ['display:flex;gap:7pt', '<section><p>A</p><p style="break-before:page">B</p><p>C</p></section>'
      + '<section><p>D</p><p>E</p></section>', ['Lead A D E', 'B C Tail']],
    ['display:grid;grid-template-columns:repeat(2,90pt);gap:8pt',
      '<section><p>A</p><p style="break-before:page">B</p><p>C</p></section>'
      + '<section><p>D</p><p>E</p></section><p>F</p>', ['Lead A D E', 'B C F Tail']],
  ])('propagates CSS item breaks in %s', (layout, items, expected) => {
    const doc = Document.New();
    const { pages } = doc.AddHtml('<style>body,p{margin:0;font:10pt/12pt monospace}</style><p>Lead</p>'
      + `<div style="${layout}">${items}</div><p>Tail</p>`, { format });
    expect(pages.map(page => text(page).split(' ').sort().join(' ')))
      .toEqual(expected.map(part => part.split(' ').sort().join(' ')));
  });

  it.each(['document', 'columns', 'page rectangle'])('breaks before a crossed grid track in a %s', (entry) => {
    // Chrome 158.0.8127.108, 240 by 150 pt print area and zero margins.
    const doc = Document.New();
    const html = gridTrackHtml('ABC', 'D');
    if (entry === 'document') {
      doc.AddHtml(html, { format: gridTrackPrint, ...noMargins });
    } else if (entry === 'columns') {
      const flow = doc.NewFlow({ format: PageFormat.custom(500, 150), columns: 2, columnGap: 20, ...noMargins });
      flow.AddHtml(html);
      flow.Render();
    } else {
      const gridRect: [number, number, number, number] = [0, 0, 240, 150];
      const { page: first } = doc.AddPage(gridTrackPrint);
      const { remainder } = first.AddHtml(html, gridRect);
      const { page: second } = doc.AddPage(gridTrackPrint);
      expect(placeElements(doc, second, remainder, gridRect).remainder).toEqual([]);
    }
    const { Pages: pages } = doc;
    expect(pages.map(pageWords)).toEqual(['A B C D Lead', 'Break Tail']);
    const firstBaseline = pages[0].GetTextFragments().find(fragment => fragment.text === 'Lead')!.quad[1];
    const next = pages[1].GetTextFragments();
    const row = next.find(fragment => fragment.text === 'Break')!;
    const tail = next.find(fragment => fragment.text === 'Tail')!;
    expect(row.quad[0]).toBeCloseTo(98);
    expect(firstBaseline - row.quad[1]).toBeCloseTo(8);
    expect(row.quad[1] - tail.quad[1]).toBeCloseTo(12);
  });

  it('continues a tall grid span alongside the track with the forced break', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml(gridTrackHtml('ABCDEFGHIJKLMNO', 'First'), { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A B C D E F First G H I J K Lead', 'Break L M N O Tail']);
    const continued = pages[1].GetTextFragments();
    expect(continued.find(f => f.text === 'L')!.quad[1] - continued.find(f => f.text === 'Break')!.quad[1]).toBeCloseTo(8);
  });

  it('opens only one page when a forced grid track follows a gap at the page boundary', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml(gridTrackHtml('ABC', 'D', 'grid-template-rows:132pt 20pt'), {
      format: gridTrackPrint, ...noMargins,
    });
    expect(pages.map(pageWords)).toEqual(['A B C D Lead', 'Break Tail']);
  });

  it('uses the crossed grid track for a break propagated from its first child', () => {
    const doc = Document.New();
    const html = gridTrackHtml('ABC', 'D').replace(
      '<p style="break-before:page;margin-top:8pt">Break</p>',
      '<section style="margin-top:8pt"><p style="break-before:page">Break</p></section>',
    );
    const { pages } = doc.AddHtml(html, { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A B C D Lead', 'Break Tail']);
  });

  it.each(['document', 'columns', 'page rectangle'])('continues a crossed grid track through a positioned group in a %s', (entry) => {
    const doc = Document.New();
    const html = wrapGridTrack(gridTrackHtml('ABC', 'D'), '<section style="position:relative;z-index:0">', '</section>');
    if (entry === 'document') {
      doc.AddHtml(html, { format: gridTrackPrint, ...noMargins });
    } else if (entry === 'columns') {
      const flow = doc.NewFlow({ format: PageFormat.custom(500, 150), columns: 2, columnGap: 20, ...noMargins });
      flow.AddHtml(html);
      flow.Render();
    } else {
      const gridRect: [number, number, number, number] = [0, 0, 240, 150];
      const { page: first } = doc.AddPage(gridTrackPrint);
      const { remainder } = first.AddHtml(html, gridRect);
      const { page: second } = doc.AddPage(gridTrackPrint);
      expect(placeElements(doc, second, remainder, gridRect).remainder).toEqual([]);
    }
    expect(doc.Pages.map(pageWords)).toEqual(['A B C D Lead', 'Break Tail']);
    const [first, second] = doc.Pages.map(page => page.GetTextFragments());
    const row = second.find(fragment => fragment.text === 'Break')!;
    expect(row.quad[0]).toBeCloseTo(98);
    expect(first.find(fragment => fragment.text === 'Lead')!.quad[1] - row.quad[1]).toBeCloseTo(8);
    expect(row.quad[1] - second.find(fragment => fragment.text === 'Tail')!.quad[1]).toBeCloseTo(12);
  });

  it('keeps the positioned frame and child layers on their grid fragments', () => {
    const doc = Document.New();
    const html = wrapGridTrack(gridTrackHtml('ABC', 'D'),
      '<section style="position:relative;z-index:0;left:10pt;padding:4pt;background:red;'
      + 'border-top:2pt solid blue;border-bottom:3pt solid magenta">'
      + '<p style="position:absolute;top:0;right:4pt;z-index:-1;background:lime">Top</p>',
      '<p style="position:absolute;bottom:0;right:4pt;background:cyan">Bottom</p>'
      + '<p style="position:absolute;right:50pt">Static</p><p>After</p></section>');
    const { pages } = doc.AddHtml(html, { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A B C D Lead Top', 'After Bottom Break Static Tail']);
    const colors = (page: Page) => parseContentStream(page.Contents)
      .flatMap(({ operator, operands }, i, ops) => operator === 're' && ops[i - 1]?.operator === 'rg'
        ? [ops[i - 1].operands.join(',')] : [])
      .filter((color, i, fills) => color !== fills[i - 1]);
    expect(pages.map(colors)).toEqual([['1,0,0', '0,0,1', '0,1,0'], ['1,0,0', '1,0,1', '0,1,1']]);
    const next = pages[1].GetTextFragments();
    const find = (label: string) => next.find(fragment => fragment.text === label)!.quad;
    expect(find('Break')[0]).toBeCloseTo(112);
    expect(find('After')[1]).toBeCloseTo(find('Static')[1]);
    expect(find('After')[1] - find('Bottom')[1]).toBeCloseTo(4);
    expect(find('After')[1] - find('Tail')[1]).toBeCloseTo(19);
  });

  it('carries a tall grid span through nested positioned groups', () => {
    const doc = Document.New();
    const html = wrapGridTrack(gridTrackHtml('ABCDEFGHIJKLMNO', 'First'),
      '<section style="position:relative;z-index:0;left:10pt"><section style="position:relative;z-index:0;left:5pt">',
      '</section></section>');
    const { pages } = doc.AddHtml(html, { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A B C D E F First G H I J K Lead', 'Break L M N O Tail']);
    const continued = pages[1].GetTextFragments();
    const row = continued.find(fragment => fragment.text === 'Break')!;
    expect(row.quad[0]).toBeCloseTo(113);
    expect(continued.find(fragment => fragment.text === 'L')!.quad[1] - row.quad[1]).toBeCloseTo(8);
  });

  const fixedBreak = '<p>First</p><p style="break-before:page">Next</p>';
  const placeFixedBreak = (group: string) => '<style>body,p{margin:0;font:10pt/12pt monospace}</style><p>Lead</p>'
    + group + '<p>Tail</p>';
  const fillsOf = (pages: Page[], color: string) => pages.map(page =>
    parseContentStream(page.Contents).flatMap(({ operator, operands }, i, ops) =>
      operator === 're' && ops[i - 1]?.operator === 'rg' && ops[i - 1].operands.join(',') === color ? [operands] : []));

  it('paints an auto-height positioned frame to the forced break', () => {
    // Chrome 159 on 240 by 150 pt paper paints 150 pt on the first page
    // and only the height of the last paragraph on the final page.
    const doc = Document.New();
    const { pages } = doc.AddHtml('<style>html,body,p{margin:0;font:10pt/12pt monospace}</style>'
      + '<section style="position:relative;z-index:0;width:180pt;background:red">'
      + '<p>A</p><p style="break-before:page">B</p></section><p>Tail</p>', { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A', 'B Tail']);
    const a = pages[0].GetTextFragments()[0];
    const next = pages[1].GetTextFragments();
    expect(next.find(f => f.text === 'B')!.quad[1]).toBeCloseTo(a.quad[1]);
    expect(a.quad[1] - next.find(f => f.text === 'Tail')!.quad[1]).toBeCloseTo(12);
    expect(fillsOf(pages, '1,0,0')).toEqual([[[0, 0, 180, 150]], [[0, 138, 180, 12]]]);
  });

  it.each(['static', 'relative'] as const)('paints an ordinary %s frame through an inner forced break', position => {
    const doc = Document.New();
    const { pages } = doc.AddHtml('<style>html,body,p{margin:0;font:10pt/12pt monospace}</style>'
      + `<section style="position:${position};width:180pt;background:red">`
      + '<p>A</p><p style="break-before:page">B</p></section><p>Tail</p>', { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A', 'B Tail']);
    const [a] = pages[0].GetTextFragments();
    const next = pages[1].GetTextFragments();
    const b = next.find(fragment => fragment.text === 'B')!;
    const tail = next.find(fragment => fragment.text === 'Tail')!;
    expect(b.quad[1]).toBeCloseTo(a.quad[1]);
    expect(b.quad[1] - tail.quad[1]).toBeCloseTo(12);
    expect(fillsOf(pages, '1,0,0')).toEqual([[[0, 0, 180, 150]], [[0, 138, 180, 12]]]);
  });

  it('paints the ordinary side borders on an intermediate page with no text', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml('<style>html,body,p{margin:0;font:10pt/12pt monospace}</style>'
      + '<section style="width:180pt;background:red;border:3pt solid lime;border-top-color:blue;border-bottom-color:cyan">'
      + '<p>A</p><div style="break-before:page"></div><p style="break-before:page">B</p></section><p>Tail</p>',
    { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A', '', 'B Tail']);
    expect(fillsOf(pages, '1,0,0')).toEqual([[[0, 0, 186, 150]], [[0, 0, 186, 150]], [[0, 135, 186, 15]]]);
    expect(fillsOf(pages, '0,1,0')).toEqual([
      [[0, 0, 3, 150], [183, 0, 3, 150]], [[0, 0, 3, 150], [183, 0, 3, 150]], [[0, 135, 3, 15], [183, 135, 3, 15]],
    ]);
    expect(fillsOf(pages, '0,0,1')).toEqual([[[0, 147, 186, 3]], [], []]);
    expect(fillsOf(pages, '0,1,1')).toEqual([[], [], [[0, 135, 186, 3]]]);
    const [b, tail] = pages[2].GetTextFragments();
    expect(b.quad[1] - tail.quad[1]).toBeCloseTo(15);
  });

  it('draws one gradient across ordinary fragments through the forced break', () => {
    const doc = Document.New();
    const first = doc.AddPage(gridTrackPrint).page;
    const second = doc.AddPage(gridTrackPrint).page;
    const { remainder } = first.AddHtml('<style>html,body,p{margin:0;font:10pt/12pt monospace}</style>'
      + '<section style="width:180pt;background:linear-gradient(red,blue) no-repeat">'
      + '<p>A</p><p>A2</p><p style="break-before:page">B</p></section><p>Tail</p>', [12, 15, 212, 105]);
    expect(placeElements(doc, second, remainder, [20, 10, 200, 120]).remainder).toEqual([]);
    expect(doc.Pages.map(pageWords)).toEqual(['A A2', 'B Tail']);
    const [before, after] = doc.Pages.map(page => decodePng(page.ToImage({ scale: 1 })));
    // The full ramp spans 105 + 12 pt. The first rectangle begins 30 pt down.
    const [r1, g1, b1] = before.at(150, 80);
    expect([r1, g1, b1]).toEqual([145, 0, 110]);
    expect(before.at(150, 134)[1]).toBe(0);
    expect(before.at(150, 135).slice(0, 3)).toEqual([255, 255, 255]);
    const [r2, g2, b2] = after.at(150, 24);
    expect([r2, g2, b2]).toEqual([16, 0, 239]);
    expect(after.at(150, 33).slice(0, 3)).toEqual([255, 255, 255]);
  });

  it('carries a tagged ordinary gradient through a break requested by a nested grid', () => {
    const doc = Document.New();
    const markup = wrapGridTrack(gridTrackHtml('ABC', 'D'),
      '<section style="width:180pt;background:linear-gradient(red,blue) no-repeat">', '<p>After</p></section>');
    doc.AddHtml(markup, { format: gridTrackPrint, ...noMargins, tagged: true, title: 'Grid break', lang: 'en' });
    const saved = Document.Open(doc.Save());
    expect(saved.Pages.map(pageWords)).toEqual(['A B C D Lead', 'After Break Tail']);
    const [before, after] = saved.Pages.map(page => decodePng(page.ToImage({ scale: 1 })));
    expect(before.at(150, 80)[0]).toBeCloseTo(152, -1);
    expect(before.at(150, 149)[1]).toBe(0);
    expect(after.at(150, 4)[0]).toBeCloseTo(42, -1);
    expect(after.at(150, 35).slice(0, 3)).toEqual([255, 255, 255]);
    expect(saved.ValidatePdfUa().Issues.filter(issue => issue.rule === 'UntaggedContent')).toEqual([]);
  });

  it('repeats side borders to both forced breaks and keeps the ending frame and flow height', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml(placeFixedBreak(
      '<section style="position:relative;z-index:0;width:180pt;background:red;padding:6pt 8pt 10pt 12pt;'
      + 'border:3pt solid lime;border-top-color:blue;border-bottom-color:cyan">'
      + '<p>A</p><p style="break-before:page;margin-top:8pt">B</p>'
      + '<p style="break-before:page">C</p></section>'), { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A Lead', 'B', 'C Tail']);
    const [first, middle, last] = pages.map(page => page.GetTextFragments());
    const lead = first.find(f => f.text === 'Lead')!;
    expect(lead.quad[1] - first.find(f => f.text === 'A')!.quad[1]).toBeCloseTo(21);
    expect(middle[0].quad[0]).toBeCloseTo(15);
    expect(lead.quad[1] - middle[0].quad[1]).toBeCloseTo(8);
    expect(last.find(f => f.text === 'C')!.quad[1]).toBeCloseTo(lead.quad[1]);
    expect(lead.quad[1] - last.find(f => f.text === 'Tail')!.quad[1]).toBeCloseTo(25);
    expect(fillsOf(pages, '0,0,1')).toEqual([[[0, 135, 206, 3]], [], []]);
    expect(fillsOf(pages, '0,1,1')).toEqual([[], [], [[0, 125, 206, 3]]]);
    expect(fillsOf(pages, '0,1,0')).toEqual([
      [[0, 0, 3, 138], [203, 0, 3, 138]],
      [[0, 0, 3, 150], [203, 0, 3, 150]],
      [[0, 125, 3, 25], [203, 125, 3, 25]],
    ]);
    expect(fillsOf(pages, '1,0,0')).toEqual([[[0, 0, 206, 138]], [[0, 0, 206, 150]], [[0, 125, 206, 25]]]);
  });

  it('extends pre-break decoration to the bottom of the caller-owned rect', () => {
    const doc = Document.New();
    const first = doc.AddPage(gridTrackPrint).page;
    const second = doc.AddPage(gridTrackPrint).page;
    const { remainder } = first.AddHtml(placeFixedBreak(
      `<section style="position:relative;z-index:0;width:180pt;background:red">${fixedBreak}</section>`),
    [12, 15, 212, 105]);
    expect(placeElements(doc, second, remainder, [20, 10, 200, 120]).remainder).toEqual([]);
    expect(doc.Pages.map(pageWords)).toEqual(['First Lead', 'Next Tail']);
    expect(fillsOf(doc.Pages, '1,0,0')).toEqual([[[12, 15, 180, 93]], [[20, 118, 180, 12]]]);
  });

  it('paints an intermediate positioned frame even when its forced page has no text', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml('<style>html,body,p{margin:0;font:10pt/12pt monospace}</style>'
      + '<section style="position:relative;z-index:0;width:180pt;background:red"><p>A</p>'
      + '<div style="break-before:page"></div><p style="break-before:page">B</p></section><p>Tail</p>',
    { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A', '', 'B Tail']);
    expect(fillsOf(pages, '1,0,0')).toEqual([[[0, 0, 180, 150]], [[0, 0, 180, 150]], [[0, 138, 180, 12]]]);
  });

  it.each([
    { source: 'paragraph', sampleY: 75, red: 136, lastRed: 12, end: 12 },
    { source: 'nested grid track', sampleY: 80, red: 152, lastRed: 42, end: 32 },
  ])('runs one gradient through the full positioned frame when a $source forces a page break',
  ({ source, sampleY, red, lastRed, end }) => {
    const doc = Document.New();
    const section = '<section style="position:relative;z-index:0;width:180pt;'
      + 'background:linear-gradient(red,blue) no-repeat">';
    const html = source === 'paragraph'
      ? '<style>html,body,p{margin:0;font:10pt/12pt monospace}</style>' + section
        + '<p>A</p><p style="break-before:page">B</p></section><p>Tail</p>'
      : wrapGridTrack(gridTrackHtml('ABC', 'D'), section, '<p>After</p></section>');
    const { pages } = doc.AddHtml(html, { format: gridTrackPrint, ...noMargins });
    const [first, last] = pages.map(page => decodePng(page.ToImage({ scale: 1 })));
    // Sample the continuous gradient away from text and clip edges.
    const [r1, g1, b1] = first.at(150, sampleY);
    expect(r1).toBeCloseTo(red, -1);
    expect(g1).toBe(0);
    expect(b1).toBeCloseTo(255 - red, -1);
    const [r2, g2, b2] = last.at(150, 4);
    expect(r2).toBeCloseTo(lastRed, -1);
    expect(g2).toBe(0);
    expect(b2).toBeCloseTo(255 - lastRed, -1);
    expect(last.at(150, end + 4).slice(0, 3)).toEqual([255, 255, 255]);
  });

  it.each([
    ['flex', false], ['grid', false], ['flex', true], ['grid', true],
  ] as const)('keeps an undersized %s at its declared height with an inner page break set to %s', (display, breaks) => {
    const doc = Document.New();
    const content = breaks ? fixedBreak : '<p>First</p><p>Next</p>';
    const { pages } = doc.AddHtml(placeFixedBreak(
      `<section style="display:${display};align-items:start;height:6pt;background:blue">`
      + `<div style="width:90pt;background:red">${content}</div></section>`,
    ), { format: gridTrackPrint, ...noMargins });
    const fragments = pages.map(page => page.GetTextFragments());
    expect(fragments.map(items => items.map(fragment => fragment.text).sort())).toEqual(
      breaks ? [['First', 'Lead', 'Tail'], ['Next']] : [['First', 'Lead', 'Next', 'Tail']],
    );
    const first = fragments[0];
    const leadY = first.find(fragment => fragment.text === 'Lead')!.quad[1];
    expect(leadY - first.find(fragment => fragment.text === 'First')!.quad[1]).toBeCloseTo(12);
    expect(leadY - first.find(fragment => fragment.text === 'Tail')!.quad[1]).toBeCloseTo(18);
    expect(leadY - fragments.at(-1)!.find(fragment => fragment.text === 'Next')!.quad[1]).toBeCloseTo(breaks ? 0 : 24);
    expect(fillsOf(pages, '0,0,1')).toEqual(breaks ? [[[0, 132, 240, 6]], []] : [[[0, 132, 240, 6]]]);
    expect(fillsOf(pages, '1,0,0')).toEqual(breaks ? [[[0, 0, 90, 138]], [[0, 138, 90, 12]]] : [[[0, 114, 90, 24]]]);
  });

  it.each(['flex', 'grid'])('ends the pre-break fragment of an undersized %s at the page edge', display => {
    const doc = Document.New();
    const { pages } = doc.AddHtml(placeFixedBreak('<p style="line-height:120pt">Space</p>'
      + `<section style="display:${display};align-items:start;height:6pt;background:blue">`
      + `<div style="width:90pt;background:red">${fixedBreak}</div></section>`), { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['First Lead Space Tail', 'Next']);
    expect(fillsOf(pages, '0,0,1')).toEqual([[[0, 12, 240, 6]], []]);
    expect(fillsOf(pages, '1,0,0')).toEqual([[[0, 0, 90, 18]], [[0, 138, 90, 12]]]);
  });

  it.each([
    ['positioned box', `<section style="position:relative;z-index:0;height:60pt">${fixedBreak}</section>`, 60, 0, 0],
    ['translated box',
      `<section style="width:180pt;height:60pt;transform:translate(15pt,10pt)">${fixedBreak}</section>`, 60, 15, 10],
    ['flex item', `<section style="display:flex;align-items:start"><div style="height:90pt">${fixedBreak}</div></section>`,
      90, 0, 0],
    ['grid item', `<section style="display:grid;align-items:start"><div style="height:90pt">${fixedBreak}</div></section>`,
      90, 0, 0],
    ['fixed-height flex container',
      `<section style="display:flex;align-items:start;height:90pt"><div>${fixedBreak}</div></section>`, 90, 0, 0],
    ['fixed-height grid container',
      `<section style="display:grid;align-items:start;height:90pt"><div>${fixedBreak}</div></section>`, 90, 0, 0],
    ['stretched grid item',
      `<section style="display:grid;grid-template-rows:60pt"><div>${fixedBreak}</div></section>`, 60, 0, 0],
  ] as const)('keeps tail flow independent of a forced continuation inside a %s', (_name, group, height, dx, dy) => {
    // Chrome 158.0.8127.108, 240 by 150 pt print area and zero margins.
    const doc = Document.New();
    const { pages } = doc.AddHtml(placeFixedBreak(group), { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['First Lead Tail', 'Next']);
    const first = pages[0].GetTextFragments();
    const continuation = pages[1].GetTextFragments()[0];
    const leadY = first.find(fragment => fragment.text === 'Lead')!.quad[1];
    expect(leadY - first.find(fragment => fragment.text === 'Tail')!.quad[1]).toBeCloseTo(12 + height);
    expect(continuation.quad[0]).toBeCloseTo(dx);
    expect(leadY - continuation.quad[1]).toBeCloseTo(dy);
  });

  it.each(['document', 'two-column flow', 'page rectangle'] as const)('keeps an ordinary fixed frame in flow in a %s', entry => {
    const markup = '<style>html,body,p{margin:0;font:10pt/12pt monospace}</style>'
      + '<section style="width:180pt;height:30pt;background:red"><p>A</p>'
      + '<p style="break-before:page">B</p></section><p>Tail</p>';
    const doc = Document.New();
    if (entry === 'document') doc.AddHtml(markup, { format: gridTrackPrint, ...noMargins });
    else if (entry === 'two-column flow') {
      const flow = doc.NewFlow({ format: PageFormat.custom(500, 150), columns: 2, columnGap: 20, ...noMargins });
      flow.AddHtml(markup);
      flow.Render();
    } else {
      const area: [number, number, number, number] = [0, 0, 240, 150];
      const first = doc.AddPage(gridTrackPrint).page;
      const { remainder, usedHeight } = first.AddHtml(markup, area);
      expect(usedHeight).toBeCloseTo(42);
      const second = doc.AddPage(gridTrackPrint).page;
      expect(placeElements(doc, second, remainder, area).remainder).toEqual([]);
    }
    expect(doc.Pages.map(pageWords)).toEqual(['A Tail', 'B']);
    expect(fillsOf(doc.Pages, '1,0,0')).toEqual([[[0, 120, 180, 30]], []]);
    const [a, tail] = doc.Pages[0].GetTextFragments();
    const [b] = doc.Pages[1].GetTextFragments();
    expect(a.quad[1] - tail.quad[1]).toBeCloseTo(30);
    expect(b.quad[1]).toBeCloseTo(a.quad[1]);
  });

  it.each(['document', 'two-column flow', 'page rectangle'] as const)('keeps a fixed frame beside a float in a %s', entry => {
    const markup = '<style>html,body,p{margin:0;font:10pt/12pt monospace}</style>'
      + '<div style="float:left;width:60pt;height:37pt;margin-right:8pt;background:blue">Float</div>'
      + '<section style="width:180pt;height:30pt;background:red"><p>A</p>'
      + '<p style="break-before:page">B</p></section><p>Tail</p>';
    const doc = Document.New();
    if (entry === 'document') doc.AddHtml(markup, { format: gridTrackPrint, ...noMargins });
    else if (entry === 'two-column flow') {
      const flow = doc.NewFlow({ format: PageFormat.custom(500, 150), columns: 2, columnGap: 20, ...noMargins });
      flow.AddHtml(markup);
      flow.Render();
    } else {
      const area: [number, number, number, number] = [0, 0, 240, 150];
      const first = doc.AddPage(gridTrackPrint).page;
      const { remainder, usedHeight } = first.AddHtml(markup, area);
      expect(usedHeight).toBeCloseTo(42);
      const second = doc.AddPage(gridTrackPrint).page;
      expect(placeElements(doc, second, remainder, area).remainder).toEqual([]);
    }
    expect(doc.Pages.map(pageWords)).toEqual(['A Float Tail', 'B']);
    expect(fillsOf(doc.Pages, '1,0,0')).toEqual([[[0, 120, 180, 30]], []]);
    expect(decodePng(doc.Pages[0].ToImage({ scale: 1 })).at(50, 20).slice(0, 3)).toEqual([0, 0, 255]);
    const first = doc.Pages[0].GetTextFragments();
    const a = first.find(fragment => fragment.text === 'A')!;
    const tail = first.find(fragment => fragment.text === 'Tail')!;
    const [b] = doc.Pages[1].GetTextFragments();
    expect(a.quad[0]).toBeCloseTo(68);
    expect(tail.quad[0]).toBeCloseTo(68);
    expect(a.quad[1] - tail.quad[1]).toBeCloseTo(30);
    expect(b.quad[0]).toBeCloseTo(0);
    expect(b.quad[1]).toBeCloseTo(a.quad[1]);
  });

  it('uses the fixed frame content width when a line wraps beside a float', () => {
    const markup = '<style>html,body,p{margin:0;font:10pt/12pt monospace}</style>'
      + '<div style="float:left;width:60pt;height:37pt;margin-right:8pt">Float</div>'
      + '<section style="width:180pt;height:30pt;background:red">'
      + '<p>ABCDEFGHIJKLMNO PQRSTUVWXYZABCD EFGHIJ</p><p style="break-before:page">B</p></section><p>Tail</p>';
    const { pages } = Document.New().AddHtml(markup, { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['ABCDEFGHIJKLMNO EFGHIJ Float PQRSTUVWXYZABCD Tail', 'B']);
    const first = pages[0].GetTextFragments();
    const lines = ['ABCDEFGHIJKLMNO', 'PQRSTUVWXYZABCD', 'EFGHIJ', 'Tail']
      .map(label => first.find(fragment => fragment.text === label)!.quad);
    expect(lines.map(quad => quad[0])).toEqual([68, 68, 68, 68]);
    expect(lines.map(quad => lines[0][1] - quad[1])).toEqual([0, 12, 24, 30]);
  });

  it('updates the line channel at each float boundary inside a fixed frame', () => {
    const markup = '<style>html,body,p{margin:0;font:10pt/12pt monospace}</style>'
      + '<div style="float:left;width:60pt;height:18pt;margin-right:8pt">Float</div>'
      + '<div style="float:right;width:60pt;height:37pt;margin-left:8pt">Right</div>'
      + '<section style="width:180pt;height:54pt;background:red">'
      + '<p style="text-align:right">One<br>Two<br>Tri<br>For<br>Fiv</p>'
      + '<p style="break-before:page">B</p></section><p>Tail</p>';
    const { pages } = Document.New().AddHtml(markup, { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['Fiv Float For One Right Tail Tri Two', 'B']);
    const first = pages[0].GetTextFragments();
    const lines = ['One', 'Two', 'Tri', 'For', 'Fiv'].map(label => first.find(fragment => fragment.text === label)!.quad);
    expect(lines.map(quad => quad[0])).toEqual([154, 154, 154, 154, 162]);
    expect(lines.map(quad => lines[0][1] - quad[1])).toEqual([0, 12, 24, 36, 48]);
  });

  it('keeps the fixed frame in place when a float fills the line channel', () => {
    const markup = '<style>html,body,p{margin:0;font:10pt/12pt monospace}</style>'
      + '<div style="float:left;width:232pt;height:37pt;margin-right:8pt">Float</div>'
      + '<section style="width:180pt;height:30pt;background:red"><p>A</p>'
      + '<p style="break-before:page">B</p></section><p>Tail</p>';
    const { pages } = Document.New().AddHtml(markup, { format: gridTrackPrint, ...noMargins });
    expect(pages.map(page => page.GetTextFragments().map(fragment => fragment.text).sort()))
      .toEqual([['A', 'Float', 'Tail'], ['B']]);
    expect(fillsOf(pages, '1,0,0')).toEqual([[[0, 120, 180, 30]], []]);
    const fragments = pages[0].GetTextFragments();
    const a = fragments.find(item => item.text === 'A')!;
    const tail = fragments.find(item => item.text === 'Tail')!;
    const floating = fragments.find(item => item.text === 'Float')!;
    expect([a.quad[0], tail.quad[0]]).toEqual([0, 0]);
    expect(floating.quad[1] - a.quad[1]).toBeCloseTo(37);
    expect(tail.quad[1]).toBeCloseTo(a.quad[1]);
  });

  it('clears a float outside the fixed frame content width', () => {
    const markup = '<style>html,body,p{margin:0;font:10pt/12pt monospace}</style>'
      + '<div style="float:right;width:60pt;height:37pt;margin-left:8pt">Right</div>'
      + '<section style="width:100pt;height:30pt;background:red"><p style="clear:right">A</p>'
      + '<p style="break-before:page">B</p></section><p>Tail</p>';
    const { pages } = Document.New().AddHtml(markup, { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A Right Tail', 'B']);
    expect(fillsOf(pages, '1,0,0')).toEqual([[[0, 120, 100, 30]], []]);
    const fragments = pages[0].GetTextFragments();
    const a = fragments.find(item => item.text === 'A')!;
    const tail = fragments.find(item => item.text === 'Tail')!;
    const right = fragments.find(item => item.text === 'Right')!;
    expect(right.quad[1] - a.quad[1]).toBeCloseTo(37);
    expect(right.quad[1] - tail.quad[1]).toBeCloseTo(30);
  });

  it('carries a fixed frame taller than the page after starting beside a float', () => {
    const markup = '<style>html,body,p{margin:0;font:10pt/12pt monospace}</style>'
      + '<div style="float:left;width:60pt;height:37pt;margin-right:8pt">Float</div>'
      + '<section style="width:180pt;height:170pt;background:red"><p>A</p>'
      + '<p style="break-before:page">B</p></section><p>Tail</p>';
    const { pages } = Document.New().AddHtml(markup, { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A Float', 'B Tail']);
    expect(fillsOf(pages, '1,0,0')).toEqual([[[0, 0, 180, 150]], [[0, 130, 180, 20]]]);
    const a = pages[0].GetTextFragments().find(fragment => fragment.text === 'A')!;
    const b = pages[1].GetTextFragments().find(fragment => fragment.text === 'B')!;
    const tail = pages[1].GetTextFragments().find(fragment => fragment.text === 'Tail')!;
    expect(a.quad[0]).toBeCloseTo(68);
    expect(b.quad[0]).toBeCloseTo(0);
    expect(b.quad[1] - tail.quad[1]).toBeCloseTo(20);
  });

  it.each([
    [6, ['A Tail', 'B'], [[[0, 144, 180, 6]], []], 6],
    [170, ['A', 'B Tail'], [[[0, 0, 180, 150]], [[0, 130, 180, 20]]], 20],
  ] as const)('reserves the %ipt ordinary frame independently of the inner break', (height, words, fills, tailOffset) => {
    const doc = Document.New();
    const { pages } = doc.AddHtml('<style>html,body,p{margin:0;font:10pt/12pt monospace}</style>'
      + `<section style="width:180pt;height:${height}pt;background:red"><p>A</p>`
      + '<p style="break-before:page">B</p></section><p>Tail</p>', { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(words);
    expect(fillsOf(pages, '1,0,0')).toEqual(fills);
    const fragments = pages.flatMap(page => page.GetTextFragments());
    const a = fragments.find(item => item.text === 'A')!;
    const tail = fragments.find(item => item.text === 'Tail')!;
    expect(a.quad[1] - tail.quad[1]).toBeCloseTo(tailOffset);
  });

  it('carries the ordinary block content box and later forced margins into two new rectangles', () => {
    const doc = Document.New();
    const area: [number, number, number, number] = [0, 0, 240, 150];
    const first = doc.AddPage(gridTrackPrint).page;
    const initial = first.AddHtml('<style>html,body,p{margin:0;font:10pt/12pt monospace}</style>'
      + '<section style="width:180pt;height:30pt;margin-left:12pt;padding:4pt 0 2pt 5pt;border:2pt solid lime;background:red">'
      + '<div><p>A</p><p style="break-before:page;margin-top:8pt">B</p></div>'
      + '<p style="break-before:page">C</p></section><p>Tail</p>', area);
    const second = doc.AddPage(gridTrackPrint).page;
    const next = placeElements(doc, second, initial.remainder, area);
    const third = doc.AddPage(gridTrackPrint).page;
    expect(placeElements(doc, third, next.remainder, area).remainder).toEqual([]);
    expect(doc.Pages.map(pageWords)).toEqual(['A Tail', 'B', 'C']);
    expect(fillsOf(doc.Pages, '1,0,0')).toEqual([[[12, 110, 189, 40]], [], []]);
    const b = second.GetTextFragments()[0];
    const c = third.GetTextFragments()[0];
    expect(b.quad[0]).toBeCloseTo(19);
    expect(c.quad[0]).toBeCloseTo(19);
    expect(c.quad[1] - b.quad[1]).toBeCloseTo(8);
  });

  it('moves a fixed frame on a leading break and detaches its later inner break', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml(placeFixedBreak('<section style="width:180pt;height:30pt;background:red">'
      + '<p style="break-before:page">A</p><p style="break-before:page">B</p></section>'),
    { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['Lead', 'A Tail', 'B']);
    expect(fillsOf(pages, '1,0,0')).toEqual([[], [[0, 120, 180, 30]], []]);
  });

  it('keeps the fixed frame on the first page when an empty child precedes the break', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml(placeFixedBreak('<section style="width:180pt;height:30pt;background:red">'
      + '<div></div><p style="break-before:page">B</p></section>'), { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['Lead Tail', 'B']);
    expect(fillsOf(pages, '1,0,0')).toEqual([[[0, 108, 180, 30]], []]);
  });

  it('resumes a fixed frame across a natural page boundary while its content breaks', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml(placeFixedBreak(
      `<p style="line-height:105pt">Spacer</p><section style="position:relative;z-index:0;height:60pt">${fixedBreak}</section>`,
    ), { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['First Lead Spacer', 'Next Tail']);
    const continuation = pages[1].GetTextFragments();
    expect(continuation.find(fragment => fragment.text === 'Next')!.quad[1]
      - continuation.find(fragment => fragment.text === 'Tail')!.quad[1]).toBeCloseTo(27);
  });

  it.each(['start', 'stretch'])('paints an auto-height item aligned %s through the break in a fixed-height layout', (align) => {
    const doc = Document.New();
    const { pages } = doc.AddHtml(placeFixedBreak(
      `<section style="display:grid;align-items:${align};height:90pt"><div style="width:90pt;background:red">`
      + fixedBreak + '<p style="break-before:page">Last</p></div></section>',
    ), { format: gridTrackPrint, ...noMargins });
    const fills = pages.map(page => parseContentStream(page.Contents).flatMap(({ operator, operands }, i, ops) =>
      operator === 're' && ops[i - 1]?.operator === 'rg' && ops[i - 1].operands.join(',') === '1,0,0' ? [operands] : []));
    expect(pages.map(pageWords)).toEqual(['First Lead Tail', 'Next', 'Last']);
    expect(fills).toEqual([[[0, 0, 90, 138]], [[0, 0, 90, 150]], [[0, 138, 90, 12]]]);
  });

  it.each([
    [60, 12, 0],
    [210, 12, 72],
    [60, 132, 42],
  ])('consumes a %ipt fixed grid track at an inner break after a %ipt lead', (track, leadHeight, remaining) => {
    // Chrome 159 consumes the track up to the page boundary. Only its
    // remainder advances Tail on the page where the item's content ends.
    const doc = Document.New();
    const html = placeFixedBreak(
      `<section style="display:grid;grid-template-columns:90pt 90pt;grid-template-rows:${track}pt;align-items:start">`
      + `<div style="background:red">${fixedBreak}</div></section>`,
    ).replace('<p>Lead', `<p style="line-height:${leadHeight}pt">Lead`);
    const { pages } = doc.AddHtml(html, { format: gridTrackPrint, ...noMargins });
    expect(pages).toHaveLength(2);
    const [first, second] = pages.map(page => page.GetTextFragments());
    expect(first.map(fragment => fragment.text).sort()).toEqual(['First', 'Lead']);
    expect(second.map(fragment => fragment.text).sort()).toEqual(['Next', 'Tail']);
    const next = second.find(fragment => fragment.text === 'Next')!;
    const tail = second.find(fragment => fragment.text === 'Tail')!;
    expect(150 - next.quad[1]).toBeCloseTo(9, 0);
    expect(next.quad[1] - tail.quad[1]).toBeCloseTo(remaining);
    const fills = pages.map(page => parseContentStream(page.Contents).flatMap(({ operator, operands }, i, ops) =>
      operator === 're' && ops[i - 1]?.operator === 'rg' && ops[i - 1].operands.join(',') === '1,0,0' ? [operands] : []));
    expect(fills).toEqual([[[0, 0, 90, 150 - leadHeight]], [[0, 138, 90, 12]]]);
  });

  it.each([
    [12, 0, true, 0, 60],
    [12, 15, true, 0, 75],
    [90, 0, false, 30, 0],
    [108, 0, false, 48, 18],
  ])('keeps later grid tracks in place after an inner break with a %ipt lead and %ipt gap',
    (lead, gap, peerOnFirstPage, tailOffset, peerOffset) => {
    const doc = Document.New();
    const html = placeFixedBreak(
      '<section style="display:grid;grid-template-columns:90pt 90pt;grid-template-rows:60pt 30pt;'
      + `row-gap:${gap}pt;align-items:start"><div style="background:red">${fixedBreak}</div>`
      + '<p style="grid-row:2">Peer</p></section>',
    ).replace('<p>Lead', `<p style="line-height:${lead}pt">Lead`);
    const { pages } = doc.AddHtml(html, { format: gridTrackPrint, ...noMargins });
    const fragments = pages.map(page => page.GetTextFragments());
    expect(fragments.map(items => items.map(item => item.text).sort().join(' ')))
      .toEqual(peerOnFirstPage ? ['First Lead Peer', 'Next Tail'] : ['First Lead', 'Next Peer Tail']);
    const [first, second] = fragments;
    const next = second.find(fragment => fragment.text === 'Next')!;
    const tail = second.find(fragment => fragment.text === 'Tail')!;
    const peer = (peerOnFirstPage ? first : second).find(fragment => fragment.text === 'Peer')!;
    const rowStart = peerOnFirstPage ? first.find(fragment => fragment.text === 'First')! : next;
    expect(rowStart.quad[1] - peer.quad[1]).toBeCloseTo(peerOffset);
    expect(150 - next.quad[1]).toBeCloseTo(9, 0);
    expect(next.quad[1] - tail.quad[1]).toBeCloseTo(tailOffset);
    expect(fillsOf(pages, '1,0,0')).toEqual([[[0, 0, 90, 150 - lead]], [[0, 138, 90, 12]]]);
  });

  it('resumes a fixed box in caller-owned rectangles and keeps later forced margins', () => {
    const doc = Document.New();
    const printRect: [number, number, number, number] = [0, 0, 240, 150];
    const { page: first } = doc.AddPage(gridTrackPrint);
    const { remainder } = first.AddHtml(placeFixedBreak(
      '<section style="position:relative;z-index:0;height:60pt">'
      + '<p>First</p><p style="break-before:page;margin-top:8pt">Next</p><p style="break-before:page">Last</p></section>',
    ), printRect);
    const { page: second } = doc.AddPage(gridTrackPrint);
    const next = placeElements(doc, second, remainder, printRect);
    const { page: third } = doc.AddPage(gridTrackPrint);
    expect(placeElements(doc, third, next.remainder, printRect).remainder).toEqual([]);
    expect(doc.Pages.map(pageWords)).toEqual(['First Lead Tail', 'Next', 'Last']);
    expect(third.GetTextFragments()[0].quad[1] - second.GetTextFragments()[0].quad[1]).toBeCloseTo(8);
  });

  it('keeps collapsed spacing inside a fixed box whose child break is suppressed', () => {
    const doc = Document.New();
    doc.AddHtml('<style>body,p{margin:0;font:10pt/12pt serif}</style>'
      + '<div style="position:fixed;top:10pt"><p style="margin-bottom:20pt">Before</p>'
      + '<p style="break-before:page;margin-top:12pt">After</p></div><p>Flow text</p>', { format });
    const fragments = doc.Pages[0].GetTextFragments();
    const before = fragments.find(fragment => fragment.text === 'Before')!;
    const after = fragments.find(fragment => fragment.text === 'After')!;
    expect(before.quad[1] - after.quad[1]).toBeCloseTo(32);
  });

  const besideFloat = '<style>body,p{margin:0;font:10pt/12pt monospace}</style>'
    + '<div style="float:left;width:60pt;height:37pt;margin-right:8pt">Float</div>';
  const breakingFlex = besideFloat + '<section style="display:flex;flex-direction:column;gap:7pt"><p>A</p>'
    + '<p style="page-break-before:always;margin-top:8pt">B</p><p>C</p></section><p>Tail</p>';
  const framedFloatFlex = breakingFlex.replace('>Float</div>', '><p>Float</p></div>');

  const breakingBlock = '<p style="break-before:page">A</p><p>Tail</p>';

  it.each(['document', 'two-column flow', 'page rectangle'] as const)('places an authored block break beside leading floats in a %s', entry => {
    const doc = Document.New();
    const html = besideFloat + breakingBlock;
    if (entry === 'document') doc.AddHtml(html, { format: gridTrackPrint, ...noMargins });
    else if (entry === 'two-column flow') {
      const flow = doc.NewFlow({ format: PageFormat.custom(500, 150), columns: 2, columnGap: 20, ...noMargins });
      flow.AddHtml(html);
      flow.Render();
    } else {
      const page = doc.AddPage(gridTrackPrint).page;
      expect(page.AddHtml(html, [0, 0, 240, 150]).remainder).toHaveLength(0);
    }
    expect(doc.Pages.map(pageWords)).toEqual(['A Float Tail']);
    const fragments = doc.Pages[0].GetTextFragments();
    const find = (label: string) => fragments.find(fragment => fragment.text === label)!.quad;
    expect(find('A')[0]).toBeCloseTo(68);
    expect(find('Tail')[0]).toBeCloseTo(68);
    expect(find('A')[1]).toBeCloseTo(find('Float')[1]);
    expect(find('A')[1] - find('Tail')[1]).toBeCloseTo(12);
  });

  it.each([
    ['preceding text', besideFloat.replace('</style>', '</style><p>Lead</p>'), breakingBlock, 'Float Lead'],
    ['preceding zero-height text', besideFloat + '<p style="line-height:0">Lead</p>', breakingBlock, 'Float Lead'],
    ['an empty intervening block', besideFloat + '<div></div>', breakingBlock, 'Float'],
    ['a container around the float', besideFloat.replace('<div style=', '<section><div style=') + '</section>', breakingBlock, 'Float'],
    ['clearance on the breaking paragraph', besideFloat, breakingBlock.replace('break-before:page', 'break-before:page;clear:left'), 'Float'],
  ] as const)('keeps the authored break with %s', (_case, before, after, firstPage) => {
    const doc = Document.New();
    const { pages } = doc.AddHtml(before + after, { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual([firstPage, 'A Tail']);
    expect(pages[1].GetTextFragments().find(fragment => fragment.text === 'A')!.quad[0]).toBeCloseTo(0);
  });

  it.each([
    ['document', 0], ['page rectangle', 0], ['document', 8], ['page rectangle', 8],
  ] as const)('moves a wrapper and its leading float together in a %s with a %ipt child margin', (entry, margin) => {
    const doc = Document.New();
    const html = besideFloat.replace('</style>', '</style><p>Lead</p><section>')
      + breakingBlock.replace('break-before:page', `break-before:page;margin-top:${margin}pt`) + '</section>';
    if (entry === 'document') doc.AddHtml(html, { format: gridTrackPrint, ...noMargins });
    else {
      const area: [number, number, number, number] = [0, 0, 240, 150];
      const { remainder } = doc.AddPage(gridTrackPrint).page.AddHtml(html, area);
      const { page: second } = doc.AddPage(gridTrackPrint);
      expect(placeElements(doc, second, remainder, area).remainder).toHaveLength(0);
    }
    const pages = doc.Pages;
    expect(pages.map(pageWords)).toEqual(['Lead', 'A Float Tail']);
    const fragments = pages[1].GetTextFragments();
    const float = fragments.find(fragment => fragment.text === 'Float')!.quad;
    const a = fragments.find(fragment => fragment.text === 'A')!.quad;
    expect(a[0]).toBeCloseTo(68);
    expect(150 - float[1]).toBeCloseTo(8.625 + margin);
    expect(a[1]).toBeCloseTo(float[1]);
  });

  it('collapses an outer wrapper margin while retaining the leading float’s own margin after a break', () => {
    const doc = Document.New();
    const html = besideFloat.replace('</style>', '</style><p>Lead</p><div style="margin-top:12pt"><section>')
      .replace('height:37pt;', 'height:37pt;margin-top:5pt;')
      + breakingBlock.replace('break-before:page', 'break-before:page;margin-top:8pt') + '</section></div>';
    const { pages } = doc.AddHtml(html, { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['Lead', 'A Float Tail']);
    const fragments = pages[1].GetTextFragments();
    const float = fragments.find(fragment => fragment.text === 'Float')!.quad;
    const a = fragments.find(fragment => fragment.text === 'A')!.quad;
    expect(a[0]).toBeCloseTo(68);
    expect(150 - a[1]).toBeCloseTo(20.625);
    expect(a[1] - float[1]).toBeCloseTo(5);
  });

  it.each(['', 'position:relative;z-index:0;'] as const)('keeps the first float’s margin with style %s', style => {
    const doc = Document.New();
    const html = besideFloat.replace('height:37pt;', `height:37pt;margin-top:12px;${style}`) + breakingBlock;
    const { pages } = doc.AddHtml(html, { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A Float Tail']);
    const fragments = pages[0].GetTextFragments();
    const baseline = (label: string) => fragments.find(fragment => fragment.text === label)!.quad[1];
    expect(baseline('A') - baseline('Float')).toBeCloseTo(9);
    expect(baseline('A') - baseline('Tail')).toBeCloseTo(12);
  });

  it('keeps the first child of a padded wrapper beside an external leading float', () => {
    const doc = Document.New();
    const html = besideFloat + `<section style="padding-top:2pt">${breakingBlock}</section>`;
    const { pages } = doc.AddHtml(html, { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A Float Tail']);
    const fragments = pages[0].GetTextFragments();
    const a = fragments.find(fragment => fragment.text === 'A')!.quad;
    const float = fragments.find(fragment => fragment.text === 'Float')!.quad;
    expect(a[0]).toBeCloseTo(68);
    expect(float[1] - a[1]).toBeCloseTo(2);
  });

  it('keeps the later break after an empty in-flow box with a leading break', () => {
    const doc = Document.New();
    const html = besideFloat + '<div style="break-before:page"></div>' + breakingBlock;
    const { pages } = doc.AddHtml(html, { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['Float', 'A Tail']);
  });

  it.each([
    ['left', '0 8pt 0 5pt', 5, 73],
    ['right', '0 5pt 0 8pt', 175, 161],
  ] as const)('paints the full %s float width within its horizontal margins', (side, margin, frameX, textX) => {
    const doc = Document.New();
    const { pages } = doc.AddHtml('<style>html,body,p{margin:0;font:10pt/12pt monospace}</style>'
      + `<div style="float:${side};width:60pt;height:37pt;margin:${margin};background:red"><p>Float</p></div>`
      + `<p style="text-align:${side}">A</p>`, { format: gridTrackPrint, ...noMargins });
    expect(pages).toHaveLength(1);
    const fragments = pages[0].GetTextFragments();
    expect(fragments.find(f => f.text === 'Float')!.quad[0]).toBeCloseTo(frameX);
    expect(fragments.find(f => f.text === 'A')!.quad[0]).toBeCloseTo(textX);
    expect(fillsOf(pages, '1,0,0')).toEqual([[[frameX, 113, 60, 37]]]);
  });

  it.each([
    { start: 'at the top of the page', lead: false, positioned: '' },
    { start: 'after a paragraph', lead: true, positioned: '' },
    { start: 'in a stacking context', lead: false, positioned: 'position:relative;z-index:0;' },
  ])('carries a tall float frame and band $start across the flex page break',
    ({ lead, positioned }) => {
      // Chrome 159 prints 150 + 20 pt of float when it starts at the top
      // of the page, or 138 + 32 pt when a paragraph precedes it.
      const doc = Document.New();
      const html = framedFloatFlex.replace('height:37pt;', `height:170pt;background:red;${positioned}`)
        .replace('</style>', '</style>' + (lead ? '<p>Lead</p>' : ''));
      const { pages } = doc.AddHtml(html, { format: gridTrackPrint, ...noMargins });
      expect(pages.map(pageWords)).toEqual([lead ? 'A Float Lead' : 'A Float', 'B C Tail']);
      const first = pages[0].GetTextFragments();
      const second = pages[1].GetTextFragments();
      expect(first.find(f => f.text === 'A')!.quad[0]).toBeCloseTo(68);
      const b = second.find(f => f.text === 'B')!;
      const c = second.find(f => f.text === 'C')!;
      const baseline = first.find(f => f.text === (lead ? 'Lead' : 'Float'))!.quad[1];
      expect(b.quad[0]).toBeCloseTo(68);
      expect(c.quad[0]).toBeCloseTo(68);
      expect(baseline - b.quad[1]).toBeCloseTo(8);
      expect(b.quad[1] - c.quad[1]).toBeCloseTo(19);
      expect(second.find(f => f.text === 'Tail')!.quad[0]).toBeCloseTo(0);
      expect(fillsOf(pages, '1,0,0')).toEqual(lead
        ? [[[0, 0, 60, 138]], [[0, 118, 60, 32]]]
        : [[[0, 0, 60, 150]], [[0, 130, 60, 20]]]);
    });

  it('paints side borders on both float fragments and the ending border on the last', () => {
    const doc = Document.New();
    const html = framedFloatFlex.replace('height:37pt;', 'height:170pt;background:red;padding:3pt;'
      + 'border:2pt solid lime;border-top-color:blue;border-bottom-color:cyan;');
    const { pages } = doc.AddHtml(html, { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A Float', 'B C Tail']);
    expect(pages[1].GetTextFragments().find(f => f.text === 'B')!.quad[0]).toBeCloseTo(78);
    expect(fillsOf(pages, '1,0,0')).toEqual([[[0, 0, 70, 150]], [[0, 120, 70, 30]]]);
    expect(fillsOf(pages, '0,1,0')).toEqual([[[0, 0, 2, 150], [68, 0, 2, 150]], [[0, 120, 2, 30], [68, 120, 2, 30]]]);
    expect(fillsOf(pages, '0,0,1')).toEqual([[[0, 148, 70, 2]], []]);
    expect(fillsOf(pages, '0,1,1')).toEqual([[], [[0, 120, 70, 2]]]);
  });

  it.each(['document', 'two-column flow'] as const)('wraps ordinary lines through a carried float in a %s', entry => {
    const doc = Document.New();
    const html = besideFloat.replace('height:37pt', 'height:170pt;background:red')
      + '<p>A</p><p style="break-before:page">B</p><p>C</p><p>D</p>';
    if (entry === 'document') doc.AddHtml(html, { format: gridTrackPrint, ...noMargins });
    else {
      const flow = doc.NewFlow({ format: PageFormat.custom(500, 150), columns: 2, columnGap: 20, ...noMargins });
      flow.AddHtml(html);
      flow.Render();
    }
    expect(doc.Pages.map(pageWords)).toEqual(['A Float', 'B C D']);
    const lines = doc.Pages[1].GetTextFragments();
    expect(lines.map(line => line.quad[0])).toEqual([68, 68, 0]);
    expect(lines[0].quad[1] - lines[1].quad[1]).toBeCloseTo(12);
    expect(lines[1].quad[1] - lines[2].quad[1]).toBeCloseTo(12);
    expect(fillsOf(doc.Pages, '1,0,0')[1]).toEqual([[0, 130, 60, 20]]);
  });

  it.each(['document', 'page rectangle'] as const)('reflows a paragraph past opposing float bottoms in a %s', entry => {
    // Chrome 159 puts A and B between both floats, C beside only the right
    // float, and D on the full width. Their baselines stay 12pt apart.
    const html = besideFloat.replace('height:37pt', 'height:20pt')
      + '<div style="float:right;width:60pt;height:28pt;margin-left:8pt">Right</div>'
      + '<p style="text-align:center">A<br>B<br>C<br>D</p>';
    const doc = Document.New();
    if (entry === 'document') doc.AddHtml(html, { format: gridTrackPrint, ...noMargins });
    else expect(doc.AddPage(gridTrackPrint).page.AddHtml(html, [0, 0, 240, 150]).remainder).toEqual([]);
    expect(doc.Pages).toHaveLength(1);
    const lines = doc.Pages[0].GetTextFragments().filter(line => /^[A-D]$/.test(line.text));
    expect(lines.map(line => line.text)).toEqual(['A', 'B', 'C', 'D']);
    expect(lines.map(line => line.quad[0])).toEqual([117, 117, 83, 117]);
    for (let i = 1; i < lines.length; i++) expect(lines[i - 1].quad[1] - lines[i].quad[1]).toBeCloseTo(12);
  });

  it('uses the full width for words on the line starting exactly at the float bottom', () => {
    const doc = Document.New();
    const html = besideFloat.replace('width:60pt;height:37pt', 'width:110pt;height:26pt')
      + '<p style="padding-top:2pt">aaaaaaaaa bbbbbbbbb ccccccccc ddddddddd eeeeeeeee fffffffff '
      + 'ggggggggg hhhhhhhhh iiiiiiiii</p>';
    const page = doc.AddPage(gridTrackPrint).page;
    expect(page.AddHtml(html, [0, 0, 240, 150]).remainder).toEqual([]);
    const fragments = page.GetTextFragments();
    const lines = fragments.filter(line => line.text !== 'Float');
    expect(lines.map(line => line.text)).toEqual([
      'aaaaaaaaa bbbbbbbbb', 'ccccccccc ddddddddd', 'eeeeeeeee fffffffff ggggggggg hhhhhhhhh', 'iiiiiiiii',
    ]);
    expect(lines.map(line => line.quad[0])).toEqual([118, 118, 0, 0]);
    expect(fragments.find(line => line.text === 'Float')!.quad[1] - lines[0].quad[1]).toBeCloseTo(2);
    expect(lines[1].quad[1] - lines[2].quad[1]).toBeCloseTo(12);
  });

  it('still requires the whole line to fit inside the physical page', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml(besideFloat.replace('height:37pt', 'height:19pt') + '<p>A<br>B</p>',
      { format: PageFormat.custom(240, 20), ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A Float', 'B']);
    expect(pages[1].GetTextFragments()[0].quad[0]).toBeCloseTo(0);
    const a = pages[0].GetTextFragments().find(line => line.text === 'A')!;
    expect(a.quad[1]).toBeCloseTo(pages[1].GetTextFragments()[0].quad[1]);
  });

  it.each(['document', 'two-column flow', 'page rectangle'])('keeps the float channel before a flex page break in a %s', (entry) => {
    // Chrome 158.0.8127.108, on 240 by 150 pt paper with zero margins.
    const doc = Document.New();
    if (entry === 'document') {
      doc.AddHtml(breakingFlex, { format: gridTrackPrint, ...noMargins });
    } else if (entry === 'two-column flow') {
      const flow = doc.NewFlow({ format: PageFormat.custom(500, 150), columns: 2, columnGap: 20, ...noMargins });
      flow.AddHtml(breakingFlex);
      flow.Render();
    } else {
      const area: [number, number, number, number] = [0, 0, 240, 150];
      const { page: first } = doc.AddPage(gridTrackPrint);
      const { remainder } = first.AddHtml(breakingFlex, area);
      const { page: second } = doc.AddPage(gridTrackPrint);
      expect(placeElements(doc, second, remainder, area).remainder).toEqual([]);
    }
    const { Pages: pages } = doc;
    expect(pages.map(pageWords)).toEqual(['A Float', 'B C Tail']);
    const first = pages[0].GetTextFragments();
    const float = first.find(fragment => fragment.text === 'Float')!;
    const a = first.find(fragment => fragment.text === 'A')!;
    const second = pages[1].GetTextFragments();
    const b = second.find(fragment => fragment.text === 'B')!;
    const c = second.find(fragment => fragment.text === 'C')!;
    expect(a.quad[0]).toBeCloseTo(68);
    expect(a.quad[1]).toBeCloseTo(float.quad[1]);
    expect(b.quad[0]).toBeCloseTo(0);
    expect(c.quad[0]).toBeCloseTo(0);
    expect(float.quad[1] - b.quad[1]).toBeCloseTo(8);
    expect(b.quad[1] - c.quad[1]).toBeCloseTo(19);
  });

  it.each([
    ['document', 'nowrap'], ['document', 'wrap'], ['page rectangle', 'nowrap'],
  ] as const)('keeps the first %s flex line beside a leading float with flex-wrap:%s', (entry, wrap) => {
    // Chrome 159 on 240 by 150 pt paper suppresses the propagated first-line
    // break when only the float precedes it.
    const width = wrap === 'wrap' ? 'width:70pt;' : '';
    const html = besideFloat + `<section style="display:flex;flex-wrap:${wrap};gap:7pt">`
      + `<p style="${width}">A</p><p style="${width}break-before:page;margin-top:8pt">B</p>`
      + `<p style="${width}">C</p></section><p>Tail</p>`;
    const doc = Document.New();
    const page = entry === 'document' ? doc.AddHtml(html, { format: gridTrackPrint, ...noMargins }).pages[0]
      : doc.AddPage(gridTrackPrint).page;
    if (entry === 'page rectangle') expect(page.AddHtml(html, [0, 0, 240, 150]).remainder).toEqual([]);
    expect(doc.Pages.map(pageWords)).toEqual(['A B C Float Tail']);
    const fragments = page.GetTextFragments();
    const find = (label: string) => fragments.find(fragment => fragment.text === label)!.quad;
    expect(find('A')[0]).toBeCloseTo(68);
    expect(find('A')[1]).toBeCloseTo(find('Float')[1]);
    expect(find('A')[1] - find('B')[1]).toBeCloseTo(8);
    expect(find('A')[1] - find('C')[1]).toBeCloseTo(wrap === 'wrap' ? 27 : 0);
  });

  it('honors the first flex line break after an in-flow line with zero advance beside the float', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml(besideFloat + '<p style="line-height:0">Lead</p>'
      + '<section style="display:flex;gap:7pt;justify-content:space-between">'
      + '<p>A</p><p style="break-before:page;margin-top:8pt">B</p><p>C</p></section><p>Tail</p>',
    { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['Float Lead', 'A B C Tail']);
    expect(pages[1].GetTextFragments().find(fragment => fragment.text === 'A')!.quad[0]).toBeCloseTo(0);
    expect(pages[1].GetTextFragments().find(fragment => fragment.text === 'C')!.quad[0]).toBeCloseTo(234);
  });

  it.each([
    ['', 28, 27], ['align-self:start;', 12, 19], ['max-height:14pt;', 14, 21],
  ] as const)('sizes the continued line and its next gap with flex item style %s', (style, height, distance) => {
    const doc = Document.New();
    const { pages } = doc.AddHtml(besideFloat + '<section style="display:flex;flex-wrap:wrap;gap:7pt">'
      + `<p style="width:94pt">A</p><p style="width:94pt;break-before:page;margin-top:8pt;background:red;${style}">B</p>`
      + '<p style="width:94pt">C</p></section><p>Tail</p>', { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A Float', 'B C Tail']);
    const float = pages[0].GetTextFragments().find(fragment => fragment.text === 'Float')!;
    const continuations = pages[1].GetTextFragments();
    const b = continuations.find(fragment => fragment.text === 'B')!;
    const c = continuations.find(fragment => fragment.text === 'C')!;
    const tail = continuations.find(fragment => fragment.text === 'Tail')!;
    expect(b.quad[0]).toBeCloseTo(0);
    expect(c.quad[0]).toBeCloseTo(0);
    expect(float.quad[1] - b.quad[1]).toBeCloseTo(8);
    expect(b.quad[1] - c.quad[1]).toBeCloseTo(distance);
    expect(c.quad[1] - tail.quad[1]).toBeCloseTo(12);
    expect(fillsOf(pages, '1,0,0')).toEqual([[], [[0, 142 - height, 94, height]]]);
  });

  it.each(['document', 'page rectangle'] as const)('clips a negative flex row margin across the forced break in a %s', (entry) => {
    // Chrome 159 puts B's box 4pt above the new page and C's box 15pt into it.
    const markup = besideFloat + '<section style="display:flex;flex-wrap:wrap;gap:7pt">'
      + '<p style="width:168pt">A</p><p style="width:94pt;break-before:page;margin-top:-4pt;background:red">'
      + '<a href="https://example.com">B</a></p>'
      + '<p style="width:168pt">C</p></section><p>Tail</p>';
    const doc = Document.New();
    const inset = entry === 'document' ? 0 : 10;
    if (entry === 'document') doc.AddHtml(markup, {
      format: gridTrackPrint, ...noMargins, tagged: true, title: 'Flex row break', lang: 'en',
    });
    else {
      const format = PageFormat.custom(260, 170);
      const area: [number, number, number, number] = [inset, inset, 240, 150];
      const first = doc.AddPage(format).page;
      const { remainder } = first.AddHtml(markup, area);
      const second = doc.AddPage(format).page;
      expect(placeElements(doc, second, remainder, area).remainder).toEqual([]);
    }
    expect(doc.Pages.map(pageWords)).toEqual(['A B Float', 'B C Tail']);
    const find = (page: Page, label: string) => page.GetTextFragments().find(fragment => fragment.text === label)!.quad;
    const [before, after] = doc.Pages;
    const natural = find(before, 'A');
    expect(natural[0]).toBeCloseTo(inset + 68);
    expect(find(before, 'B')[1]).toBeCloseTo(natural[1] - 146);
    expect(find(after, 'B')[1]).toBeCloseTo(natural[1] + 4);
    expect(find(after, 'C')[1]).toBeCloseTo(natural[1] - 15);
    expect(find(after, 'Tail')[1]).toBeCloseTo(natural[1] - 27);
    expect(doc.Pages.map(page => page.Annotations.map(annotation => annotation.Subtype))).toEqual([['Link'], ['Link']]);
    expect(before.Annotations[0].Rect?.[1]).toBeCloseTo(inset);
    expect(after.Annotations[0].Rect?.[3]).toBeCloseTo(inset + 150);
    const [first, second] = doc.Pages.map(page => decodePng(page.ToImage({ scale: 1 })));
    expect(first.at(inset + 40, inset + 145).slice(0, 3)).toEqual([255, 255, 255]);
    expect(first.at(inset + 40, inset + 147).slice(0, 3)).toEqual([255, 0, 0]);
    expect(second.at(inset + 40, inset + 7).slice(0, 3)).toEqual([255, 0, 0]);
    expect(second.at(inset + 40, inset + 8).slice(0, 3)).toEqual([255, 255, 255]);
    if (entry === 'document') expect(doc.ValidatePdfUa().Issues.map(issue => issue.rule)).not.toContain('UntaggedContent');
    if (inset > 0) {
      expect(first.at(inset + 40, inset + 151).slice(0, 3)).toEqual([255, 255, 255]);
      expect(second.at(inset + 40, inset - 1).slice(0, 3)).toEqual([255, 255, 255]);
    }
  });

  it('keeps the break when a negatively offset flex item is entirely above the new page', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml(besideFloat + '<section style="display:flex;flex-wrap:wrap;gap:7pt">'
      + '<p style="width:168pt">A</p><p style="width:94pt;break-before:page;margin-top:-14pt">B</p>'
      + '<p style="width:168pt">C</p></section><p>Tail</p>', { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A B Float', 'C Tail']);
    const a = pages[0].GetTextFragments().find(fragment => fragment.text === 'A')!;
    const b = pages[0].GetTextFragments().find(fragment => fragment.text === 'B')!;
    const c = pages[1].GetTextFragments().find(fragment => fragment.text === 'C')!;
    expect(a.quad[1] - b.quad[1]).toBeCloseTo(136);
    expect(a.quad[1] - c.quad[1]).toBeCloseTo(7);
  });

  it('keeps a peer on the forced flex row at its own cross-axis offset', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml(besideFloat + '<section style="display:flex;flex-wrap:wrap;gap:7pt">'
      + '<p style="width:168pt">A</p><p style="width:94pt;break-before:page;margin-top:-4pt">B</p>'
      + '<p style="width:65pt">C</p></section><p>Tail</p>', { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A B Float', 'B C Tail']);
    const a = pages[0].GetTextFragments().find(fragment => fragment.text === 'A')!;
    const c = pages[1].GetTextFragments().find(fragment => fragment.text === 'C')!;
    const tail = pages[1].GetTextFragments().find(fragment => fragment.text === 'Tail')!;
    expect(c.quad[0]).toBeCloseTo(101);
    expect(c.quad[1]).toBeCloseTo(a.quad[1]);
    expect(c.quad[1] - tail.quad[1]).toBeCloseTo(12);
  });

  it('stretches the peers of a resumed flex item and places the following block below the last line', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml('<style>html,body,p{margin:0;font:10pt/12pt monospace}</style><p>Lead</p>'
      + '<section style="display:flex;flex-wrap:wrap;gap:7pt"><p style="width:240pt">A</p>'
      + '<p style="width:94pt;break-before:page;margin-top:8pt;background:red">B</p>'
      + '<p style="width:94pt;background:lime">D</p></section><p>Tail</p>', { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A Lead', 'B D Tail']);
    const fragments = pages[1].GetTextFragments();
    const d = fragments.find(fragment => fragment.text === 'D')!;
    const tail = fragments.find(fragment => fragment.text === 'Tail')!;
    expect(d.quad[1] - tail.quad[1]).toBeCloseTo(36);
    expect(fillsOf(pages, '1,0,0')).toEqual([[], [[0, 114, 94, 28]]]);
    expect(fillsOf(pages, '0,1,0')).toEqual([[], [[101, 122, 94, 28]]]);
  });

  it.each([72, -4])('restores the declared %ipt flex margin on the new page', (margin) => {
    const doc = Document.New();
    const { pages } = doc.AddHtml(breakingFlex.replace('gap:7pt', `gap:7pt;margin-left:${margin}pt`),
      { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['A Float', 'B C Tail']);
    const a = pages[0].GetTextFragments().find(fragment => fragment.text === 'A')!;
    const b = pages[1].GetTextFragments().find(fragment => fragment.text === 'B')!;
    expect(a.quad[0]).toBeCloseTo(Math.max(68, margin));
    expect(b.quad[0]).toBeCloseTo(margin);
  });

  it('propagates a leading flex break through a block frame beside a float', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml(besideFloat
      + '<div style="border-top:2pt solid"><section style="display:flex;flex-flow:column wrap">'
      + '<p style="break-before:page;margin-top:8pt">B</p><p>C</p></section></div><p>Tail</p>',
    { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['Float', 'B C Tail']);
    const b = pages[1].GetTextFragments().find(fragment => fragment.text === 'B')!;
    expect(b.quad[0]).toBeCloseTo(0);
    expect(pages[0].GetTextFragments()[0].quad[1] - b.quad[1]).toBeCloseTo(10);
  });

  it('coalesces a leading wrapped flex break with the containing block break', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml(besideFloat + '<div style="break-before:page">'
      + '<section style="display:flex;flex-flow:column wrap"><p style="break-before:page">B</p><p>C</p>'
      + '</section></div><p>Tail</p>', { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['Float', 'B C Tail']);
  });

  it('keeps the containing block margin when a wrapped flex line still starts with a break', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml(besideFloat.replace('height:37pt', 'height:75pt')
      + '<p style="margin-bottom:20pt">Before</p><div style="margin-top:20pt">'
      + '<section style="display:flex;flex-wrap:wrap;gap:7pt;margin-top:5pt">'
      + '<p style="width:80pt;break-before:page;margin-top:8pt">B</p><p style="width:80pt">C</p>'
      + '</section></div><p>Tail</p>', { format: gridTrackPrint, ...noMargins });
    expect(pages.map(pageWords)).toEqual(['Before Float', 'B C Tail']);
    const before = pages[0].GetTextFragments().find(fragment => fragment.text === 'Before')!;
    const b = pages[1].GetTextFragments().find(fragment => fragment.text === 'B')!;
    expect(before.quad[1] - b.quad[1]).toBeCloseTo(28);
  });

  it('preserves a flex item break inside an HTML list following a float', () => {
    const doc = Document.New();
    const { pages } = doc.AddHtml(besideFloat + '<ul><li><section style="display:flex;flex-flow:column wrap">'
      + '<p style="break-before:page;margin-top:8pt">B</p><p>C</p></section></li></ul><p>Tail</p>',
    { format: gridTrackPrint, ...noMargins });
    expect(pages.map(page => text(page).match(/\b(Float|B|C|Tail)\b/g)?.sort()))
      .toEqual([['Float'], ['B', 'C', 'Tail']]);
  });

  it('advances when a retained margin takes up the whole new page', () => {
    const doc = Document.New();
    doc.AddHtml('<style>body,p{margin:0;font:10pt/12pt serif}</style><p>Before</p>'
      + '<p style="break-before:page;margin-top:120pt">After</p>', {
    format: PageFormat.custom(180, 90), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
    onPage: (_page, index) => {
      if (index >= 3) throw new Error('The retained margin must not repeat on further pages');
    },
  });
    expect(doc.Pages.map(text)).toEqual(['Before', '', 'After']);
    expect(doc.Pages[2].GetTextFragments()[0].quad[1]).toBeGreaterThan(0);
  });

  it('preserves empty break paragraphs without a leading blank page', () => {
    // The Chrome print has a blank page between First and Second and a blank
    // page at the end. The forced break before First adds no page.
    const doc = Document.New();
    const result = doc.AddHtml(`
      <p style="page-break-before:always">First</p>
      <p style="page-break-before:always"></p>
      <p style="break-before:page">Second</p>
      <p style="page-break-before:always"></p>`, { format });
    expect(result.pages.map(text)).toEqual(['First', '', 'Second', '']);
  });

  it('breaks once before a block with text surrounding a child block', () => {
    const doc = Document.New();
    const result = doc.AddHtml(`
      <p>First</p>
      <div style="break-before:page">Leading<p>Child</p>Trailing</div>`, { format });
    expect(result.pages.map(text)).toEqual(['First', 'Leading Child Trailing']);
  });

  it('breaks before a block nested in a list item', () => {
    const doc = Document.New();
    const result = doc.AddHtml(`
      <ol><li><p>First</p><p style="break-before:page">Second</p></li></ol>`, { format });
    expect(result.pages.map(text)).toEqual(['1. First', 'Second']);
  });

  it('keeps content in a fixed box when a child declares a page break', () => {
    const doc = Document.New();
    const result = doc.AddHtml(`
      <div style="position:fixed;top:40pt">
        <p>Fixed first</p><p style="break-before:page">Fixed second</p>
      </div>
      <main>Flow text</main>`, { format });
    expect(result.pages).toHaveLength(1);
    expect(text(result.pages[0])).toContain('Fixed first Fixed second');
  });

  it('moves a multi-column flow to the next physical page', () => {
    const doc = Document.New();
    const flow = doc.NewFlow({ format, columns: 2, columnGap: 12 });
    flow.AddParagraph('Before HTML');
    flow.AddHtml('<p style="break-before: page">Next page</p>');
    flow.AddParagraph('After HTML');
    const pages = flow.Render();
    expect(pages.map(text)).toEqual(['Before HTML', 'Next page After HTML']);
    expect(pages[1].GetTextFragments()[0].quad[0]).toBeLessThan(100);
  });

  it('returns the portion after the break from a fixed page rectangle', () => {
    const doc = Document.New();
    const { page: first } = doc.AddPage(format);
    const { remainder } = first.AddHtml(filing, rect);
    expect(text(first)).toBe('Cover');
    expect(doc.Pages).toHaveLength(1);
    const { page: second } = doc.AddPage(format);
    expect(placeElements(doc, second, remainder, rect).remainder).toEqual([]);
    expect(text(second)).toBe('Table of Contents Section');
  });
});
