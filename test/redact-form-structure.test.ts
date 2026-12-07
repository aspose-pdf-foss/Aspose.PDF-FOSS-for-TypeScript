import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { UnsupportedFeatureError } from '../src/errors.js';
import { inflateStream } from '../src/flate.js';
import { isDict, isStream, type PdfObject } from '../src/types.js';
import { buildRawPdf } from './helpers/build-page-tree-pdf.js';
import { decodePng } from './helpers/decode-png.js';

function stream(content: string, entries = ''): string {
  return `<< ${entries} /Length ${content.length} >>\nstream\n${content}\nendstream`;
}

function form(key: number, label: string): string {
  const content = `/P << /MCID 0 /ActualText (${label}) >> BDC BT /F 12 Tf 10 20 Td (visible) Tj ET EMC\n`
    + '/P << /MCID 1 >> BDC BT /F 12 Tf 10 70 Td (upper) Tj ET EMC';
  return stream(content, `/Type /XObject /Subtype /Form /BBox [0 0 100 100] /StructParents ${key} `
    + '/Resources << /Font << /F << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >>');
}

function taggedForms(shareTaggedForm = false): Uint8Array {
  const secondForm = shareTaggedForm ? '6 0 R' : '7 0 R';
  return buildRawPdf([
    '<< /Type /Catalog /Pages 2 0 R /StructTreeRoot 8 0 R /MarkInfo << /Marked true >> >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 /MediaBox [0 0 100 100] >>',
    '<< /Type /Page /Parent 2 0 R /Resources << /XObject << /F 6 0 R >> >> /Contents 5 0 R >>',
    `<< /Type /Page /Parent 2 0 R /Resources << /XObject << /F ${secondForm} >> >> /Contents 5 0 R >>`,
    stream('/F Do'),
    form(4, 'private-form'),
    form(5, 'other-page'),
    '<< /Type /StructTreeRoot /K [9 0 R 11 0 R 12 0 R] /ParentTree << /Nums [4 [9 0 R 11 0 R] 5 [12 0 R]] >> >>',
    '<< /Type /StructElem /S /P /P 8 0 R /Pg 3 0 R /Alt (private-owner) /K 10 0 R >>',
    '<< /Type /MCR /Stm 6 0 R /MCID 0 >>',
    '<< /Type /StructElem /S /P /P 8 0 R /Alt (upper-owner) /K [<< /Type /MCR /Pg 3 0 R /Stm 6 0 R /MCID 1 >>] >>',
    `<< /Type /StructElem /S /P /P 8 0 R /Pg 4 0 R /Alt (other-owner) /K << /Type /MCR /Stm ${secondForm} /MCID 0 >> >>`,
  ]);
}

function editedForm(doc: Document, pageIndex: number): PdfObject {
  const objects = doc.resolve(doc.Pages[pageIndex].Resources!.get('XObject'));
  if (!isDict(objects)) throw new Error('missing Form resources');
  return objects.get('F')!;
}

it('rebinds all structure references to the edited Form and drops its private bytes on full save', () => {
  const doc = Document.Open(taggedForms());
  doc.Pages[0].Redact([[0, 10, 95, 37]]);
  const saved = Document.Open(doc.Save());
  const forms = [...saved.objectEntries()].map(([, object]) => object).filter(isStream)
    .map(object => Buffer.from(inflateStream(object)).toString('latin1'));
  expect(forms.join('\n')).not.toContain('private-form');
  expect(forms.join('\n')).toContain('other-page');
  expect(saved.Pages[0].GetText()).toContain('upper');
  const image = decodePng(saved.Pages[0].ToImage({ scale: 1 }));
  expect(image.at(90, 75)).toEqual([0, 0, 0, 255]);
  expect(image.at(97, 75)).toEqual([255, 255, 255, 255]);
  const tree = saved.GetStructTree()!;
  for (const [key, mcid, index, alt] of [[4, 0, 0, undefined], [4, 1, 0, 'upper-owner'], [5, 0, 1, 'other-owner']] as const) {
    const element = tree.ElementFor(key, mcid)!;
    expect(element.Alt).toBe(alt);
    const kids = saved.resolve(element.Dict.get('K'));
    const mcr = Array.isArray(kids) ? saved.resolve(kids[0]) : kids;
    if (!isDict(mcr)) throw new Error('missing marked-content reference');
    expect(mcr.get('Stm')).toEqual(editedForm(saved, index));
  }
});

it('preserves both pages and their structure when a tagged Form has conflicting page bindings', () => {
  const doc = Document.Open(taggedForms(true));
  const before = doc.Save();
  expect(() => doc.Pages[0].Redact([[0, 10, 95, 37]])).toThrow(UnsupportedFeatureError);
  expect(doc.Save()).toEqual(before);
});
