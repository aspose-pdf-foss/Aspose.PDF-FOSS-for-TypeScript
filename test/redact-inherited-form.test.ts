import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { parseContentStream } from '../src/content.js';
import { inflateStream } from '../src/flate.js';
import { isDict, isName, isStream, isString, name, type PdfObject } from '../src/types.js';
import { buildTwoImagePage } from './helpers/build-edit-pdf.js';
import { decodePng } from './helpers/decode-png.js';

it('prunes the deleted image and preserves names still used by a resource-less Form', () => {
  const doc = Document.Open(buildTwoImagePage('/Fm0 Do'));
  const page = doc.Pages[0];
  const xobjects = doc.resolve(page.Resources!.get('XObject'));
  if (!isDict(xobjects)) throw new Error('missing image resources');
  const dict = new Map<string, PdfObject>([
    ['Type', name('XObject')], ['Subtype', name('Form')], ['BBox', [0, 0, 300, 300]],
  ]);
  const raw = Buffer.from([
    '/Figure << /Alt (removed) >> BDC q 10 0 0 10 50 50 cm /Im0 Do Q EMC',
    '/Figure << /Alt (kept) >> BDC q 10 0 0 10 150 150 cm /Im1 Do Q EMC',
    'BT /F1 12 Tf 150 180 Td (caption) Tj ET',
  ].join('\n'));
  xobjects.set('Fm0', doc.allocObject({ kind: 'stream', dict, raw }));

  page.Redact([[49, 49, 61, 61]]);
  const saved = Document.Open(doc.Save());
  const output = saved.Pages[0];
  const kept = saved.resolve(output.Resources!.get('XObject'));
  if (!isDict(kept)) throw new Error('missing saved resources');
  expect(kept.has('Im1')).toBe(true);
  expect(kept.has('Im0')).toBe(false);
  const drawn = parseContentStream(output.Contents).find(op => op.operator === 'Do')?.operands[0];
  const form = isName(drawn) ? saved.resolve(kept.get(drawn.name)) : undefined;
  if (!isStream(form)) throw new Error('missing saved Form');
  const descriptions = parseContentStream(inflateStream(form))
    .filter(op => op.operator === 'BDC')
    .map(op => isDict(op.operands[1]) ? op.operands[1].get('Alt') : undefined);
  expect(descriptions.map(alt => isString(alt) ? Buffer.from(alt.bytes).toString() : undefined))
    .toEqual([undefined, 'kept']);
  const fonts = saved.resolve(output.Resources!.get('Font'));
  expect(isDict(fonts) && fonts.has('F1')).toBe(true);
  expect(output.GetText()).toContain('caption');
  expect(decodePng(output.ToImage({ scale: 1 })).at(155, 145)).toEqual([0, 0, 0, 255]);
});
