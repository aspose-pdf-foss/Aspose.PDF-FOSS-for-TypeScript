import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { UnsupportedFeatureError } from '../src/errors.js';
import { isArray, isDict } from '../src/types.js';
import { lookupNumberTree } from '../src/numbertree.js';
import { visitContent } from '../src/text.js';
import { buildRawPdf } from './helpers/build-page-tree-pdf.js';

function documentForm(mixed: boolean, replacement: boolean) {
  const contents = 'q /F Do Q q 1 0 0 1 110 0 cm /F Do Q';
  const form = '/P << /MCID 2 >> BDC BT /F1 12 Tf 10 20 Td (visible) Tj ET EMC';
  return Document.Open(buildRawPdf([
    '<< /Type /Catalog /Pages 2 0 R /StructTreeRoot 6 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 220 100] >>',
    '<< /Type /Page /Parent 2 0 R /Contents 4 0 R /Resources << /XObject << /F 5 0 R >> >> >>',
    `<< /Length ${contents.length} >>\nstream\n${contents}\nendstream`,
    `<< /Type /XObject /Subtype /Form /StructParents 4 /BBox [0 0 100 100] /Length ${form.length} `
      + `/Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> >>\nstream\n${form}\nendstream`,
    '<< /Type /StructTreeRoot /K 7 0 R /ParentTree << /Nums [4 [null null 8 0 R null]] >> >>',
    `<< /Type /StructElem /S /Document /P 6 0 R ${replacement ? '/ActualText (full text)' : ''} /K [8 0 R${mixed ? ' 9 0 R' : ''}] >>`,
    '<< /Type /StructElem /S /P /ID (source-id) /P 7 0 R /K << /Type /MCR /Stm 5 0 R /Pg 3 0 R /MCID 2 >> >>',
    '<< /Type /StructElem /S /Note /P 7 0 R /Alt (unrelated) >>',
  ]));
}

it('keeps one Document and preserves its whole-Form restatement on the intact draw', () => {
  const doc = documentForm(false, true);
  doc.Pages[0].Redact([[8, 18, 15, 35]]);
  const tree = Document.Open(doc.Save()).GetStructTree()!;
  expect(tree.Children.map(e => e.Type)).toEqual(['Document']);
  const root = tree.Children[0];
  expect(root.ActualText).toBeUndefined();
  expect(root.Children.map(e => e.ActualText)).toEqual([undefined, 'full text']);
  expect(root.Children[0].Children[0].Dict.has('ID')).toBe(false);
  expect(root.Children[1].Children[0].Dict.has('ID')).toBe(true);
});

it('preserves unrelated siblings, the original owner ID and holes in the parent-tree array', () => {
  const doc = documentForm(true, false);
  doc.Pages[0].Redact([[8, 18, 15, 35]]);
  const saved = Document.Open(doc.Save());
  const tree = saved.GetStructTree()!;
  expect(tree.Children.map(e => e.Type)).toEqual(['Document']);
  const kids = tree.Children[0].Children;
  expect(kids.map(k => k.Type)).toEqual(['P', 'P', 'Note']);
  expect(kids[2].Alt).toBe('unrelated');
  expect(kids.map(k => k.Dict.has('ID'))).toEqual([false, true, false]);
  const parentTree = saved.resolve(tree.Dict.get('ParentTree'));
  if (!isDict(parentTree)) throw new Error('missing parent tree');
  for (const [key, owner] of [[5, kids[0]], [4, kids[1]]] as const) {
    const slots = saved.resolve(lookupNumberTree(saved, parentTree, key));
    if (!isArray(slots)) throw new Error('missing Form parent array');
    expect(slots).toEqual([null, null, owner.Ref, null]);
  }
});

it('retains the document when its restatement spans the Form and unrelated structure', () => {
  const doc = documentForm(true, true);
  const before = doc.Save();
  expect(() => doc.Pages[0].Redact([[8, 18, 15, 35]])).toThrow(UnsupportedFeatureError);
  expect(doc.Save()).toEqual(before);
});

function nestedForms(extraInner = false) {
  const stream = (body: string, entries = '') => `<< ${entries} /Length ${body.length} >>\nstream\n${body}\nendstream`;
  const font = '/Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >>';
  const form = '/Type /XObject /Subtype /Form /BBox [0 0 100 100]';
  return Document.Open(buildRawPdf([
    '<< /Type /Catalog /Pages 2 0 R /StructTreeRoot 7 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [0 0 220 100] >>',
    '<< /Type /Page /Parent 2 0 R /Contents 4 0 R /Resources << /XObject << /Outer 5 0 R /Inner 6 0 R >> >> >>',
    stream('/Outer Do q 1 0 0 1 110 0 cm /Outer Do Q' + (extraInner ? ' q 1 0 0 1 130 40 cm /Inner Do Q' : '')),
    stream('/P << /MCID 0 >> BDC BT /F1 12 Tf 10 70 Td (outer) Tj ET EMC /Inner Do',
      `${form} /StructParents 4 /Resources << ${font} /XObject << /Inner 6 0 R >> >>`),
    stream('/P << /MCID 0 >> BDC BT /F1 12 Tf 10 20 Td (inner) Tj ET EMC',
      `${form} /StructParents 5 /Resources << ${font} >>`),
    '<< /Type /StructTreeRoot /K 8 0 R /ParentTree << /Nums [4 [9 0 R] 5 [9 0 R]] >> >>',
    '<< /Type /StructElem /S /Document /P 7 0 R /K [9 0 R 10 0 R] >>',
    '<< /Type /StructElem /S /P /P 8 0 R /Pg 3 0 R /Alt (whole paragraph) /K '
      + '[<< /Type /MCR /Stm 5 0 R /MCID 0 >> << /Type /MCR /Stm 6 0 R /MCID 0 >>] >>',
    '<< /Type /StructElem /S /Note /P 8 0 R /Alt (sibling) >>',
  ]));
}

it('keeps an outer and inner Form in one paragraph for each repeated draw', () => {
  const doc = nestedForms();
  doc.Pages[0].Redact([[8, 18, 15, 35]]);
  const saved = Document.Open(doc.Save());
  const tree = saved.GetStructTree()!;
  const document = tree.Children[0];
  const kids = document.Children;
  expect(kids.map(k => k.Type)).toEqual(['P', 'P', 'Note']);
  expect(kids.map(k => k.Alt)).toEqual([undefined, 'whole paragraph', 'sibling']);
  let seen = 0;
  visitContent(saved, saved.Pages[0], { enterForm(_name, form) {
    const para = kids[Math.floor(seen / 2)];
    expect(para.Parent!.Dict).toBe(document.Dict);
    expect(tree.ElementFor(Number(form.dict.get('StructParents')), 0)!.Dict).toBe(para.Dict);
    const marks = saved.resolve(para.Dict.get('K'));
    if (!isArray(marks)) throw new Error('missing paragraph marks');
    const mark = saved.resolve(marks[seen++ % 2]);
    expect(isDict(mark) && saved.resolve(mark.get('Stm'))).toBe(form);
    return () => {};
  } });
  expect(seen).toBe(4);
});

it('preserves the original when a shared paragraph also names a standalone inner draw', () => {
  const doc = nestedForms(true);
  const before = doc.Save();
  expect(() => doc.Pages[0].Redact([[8, 18, 15, 35]])).toThrow(UnsupportedFeatureError);
  expect(doc.Save()).toEqual(before);
});
