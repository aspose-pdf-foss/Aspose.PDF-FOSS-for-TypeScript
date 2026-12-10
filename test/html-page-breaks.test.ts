import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { placeElements } from '../src/flowplace.js';
import { PageFormat } from '../src/pageformat.js';
import type { Page } from '../src/page.js';

const format = PageFormat.custom(658, 842);
const rect: [number, number, number, number] = [90, 72, 478, 698];
const text = (page: Page) => page.GetText().trim().replace(/\s+/g, ' ');

const filing = `<!doctype html><p>Cover</p>
<p Style='page-break-before:always'>
<hr size="3" style="color:#999" width="100%" align="center">
<h5 align="left"><a href="#toc">Table of Contents</a></h5>
<p id="toc">Section</p>`;

describe('HTML print page breaks', () => {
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

  it('keeps collapsed spacing when a positioned group suppresses the child break', () => {
    const doc = Document.New();
    doc.AddHtml('<style>body,p{margin:0;font:10pt/12pt serif}</style>'
      + '<p style="margin-bottom:20pt">Before</p><div style="position:relative;z-index:1">'
      + '<p style="break-before:page;margin-top:12pt">After</p></div>', { format });
    expect(doc.Pages.map(text)).toEqual(['Before After']);
    const [before, after] = doc.Pages[0].GetTextFragments().map(fragment => fragment.quad[1]);
    expect(before - after).toBeCloseTo(32);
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
