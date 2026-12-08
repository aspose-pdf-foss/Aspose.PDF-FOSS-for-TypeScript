import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { StructElement } from '../src/struct.js';
import { buildRawPdf } from './helpers/build-page-tree-pdf.js';

function stream(content: string, entries = ''): string {
  return `<< ${entries} /Length ${content.length} >>\nstream\n${content}\nendstream`;
}

function taggedPage(): Document {
  const form = '/Type /XObject /Subtype /Form /BBox [0 0 100 100]';
  return Document.Open(buildRawPdf([
    '<< /Type /Catalog /Pages 2 0 R /StructTreeRoot 7 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 300 100] >>',
    '<< /Type /Page /Parent 2 0 R /StructParents 0 /Contents 4 0 R /Resources << /XObject << /A 5 0 R /B 6 0 R >> '
      + '/Font << /F << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> >>',
    stream('/A Do /P <</MCID 0>> BDC q 1 0 0 1 150 0 cm /B Do Q EMC'),
    stream('BT /F 10 Tf 10 20 Td /Span <</MCID 0>> BDC (old) Tj EMC ET', form + ' /StructParents 1'),
    stream('BT /F 10 Tf 10 20 Td /P <</MCID 1>> BDC (a) Tj /Span <</MCID 0>> BDC (b) Tj EMC (c) Tj EMC ET', form + ' /StructParents 2'),
    '<< /Type /StructTreeRoot /K [8 0 R 9 0 R 11 0 R] /ParentTree << /Nums [0 [11 0 R] 1 [8 0 R] 2 [10 0 R 9 0 R]] >> >>',
    '<< /Type /StructElem /P 7 0 R /Pg 3 0 R /S /Span /K << /Type /MCR /Stm 5 0 R /MCID 0 >> >>',
    '<< /Type /StructElem /P 7 0 R /Pg 3 0 R /S /P /K [<< /Type /MCR /Stm 6 0 R /MCID 1 >> 10 0 R] >>',
    '<< /Type /StructElem /P 9 0 R /S /Span /K << /Type /MCR /Stm 6 0 R /MCID 0 >> >>',
    '<< /Type /StructElem /P 7 0 R /Pg 3 0 R /S /P /K 0 >>',
  ]));
}

it('resolves each MCR in its named Form, including its page-space bounds', () => {
  const [first, second] = taggedPage().GetStructTree()!.Children;
  expect(first.GetText()).toBe('old');
  expect(second.Children[0].GetText()).toBe('b');
  expect(first.GetBBox()![2]).toBeLessThan(40);
  expect(second.Children[0].GetBBox()![0]).toBeGreaterThan(160);
});

it('uses the child MCR stream when splitting its parent text around the child', () => {
  const parent = taggedPage().GetStructTree()!.Children[1];
  expect(parent.Nodes.map(n => n instanceof StructElement ? n.GetText() : n.text)).toEqual(['a', 'b', 'c']);
});

it('keeps the complete Form draw in its enclosing page MCID', () => {
  const wrapper = taggedPage().GetStructTree()!.Children[2];
  expect(wrapper.GetText()).toBe('abc');
  expect(wrapper.GetBBox()![0]).toBe(160);
});

it('emits Form glyphs once when the enclosing page mark and a descendant both reference them', () => {
  const doc = Document.Open(buildRawPdf([
    '<< /Type /Catalog /Pages 2 0 R /StructTreeRoot 6 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 100 100] >>',
    '<< /Type /Page /Parent 2 0 R /StructParents 0 /Contents 4 0 R /Resources << /XObject << /F 5 0 R >> '
      + '/Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> >>',
    stream('/P <</MCID 0>> BDC /F Do EMC'),
    stream('BT /F1 10 Tf 10 20 Td (left) Tj /Span <</MCID 0>> BDC (middle) Tj EMC (right) Tj ET',
      '/Type /XObject /Subtype /Form /BBox [0 0 100 100] /StructParents 1'),
    '<< /Type /StructTreeRoot /K 7 0 R /ParentTree << /Nums [0 [7 0 R] 1 [9 0 R]] >> >>',
    '<< /Type /StructElem /P 6 0 R /Pg 3 0 R /S /P /K [0 8 0 R] >>',
    '<< /Type /StructElem /P 7 0 R /S /Span /K 9 0 R >>',
    '<< /Type /StructElem /P 8 0 R /S /Span /K << /Type /MCR /Stm 5 0 R /MCID 0 >> >>',
  ]));
  const parent = doc.GetStructTree()!.Children[0];
  expect(parent.GetText().split(/\s+/)).toEqual(['left', 'middle', 'right']);
  expect(parent.GetText(() => true)).not.toContain('middle');
  expect(parent.Nodes.map(n => n instanceof StructElement ? n.GetText() : n.text)).toEqual(['left', 'middle', 'right']);
  expect(doc.ToMarkdown().trim()).toBe('leftmiddleright');
});

it('refreshes structure text and bounds on live handles after a Form edit', () => {
  const doc = taggedPage();
  const owner = doc.GetStructTree()!.Children[0];
  expect(owner.GetText()).toBe('old');
  doc.Pages[0].Redact([[10, 18, 12, 24]]);
  expect(owner.GetText()).toBe('ld');
  expect(owner.GetBBox()![0]).toBeGreaterThan(14);
  expect(owner.Nodes.map(n => n instanceof StructElement ? n.GetText() : n.text)).toEqual(['ld']);
});
