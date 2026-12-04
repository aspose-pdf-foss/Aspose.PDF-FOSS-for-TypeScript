import { describe, expect, it } from 'vitest';
import { balancePageTree } from '../src/balancedpagetree.js';
import { Document } from '../src/document.js';
import { PdfParseError, UnsupportedFeatureError } from '../src/errors.js';
import { serializeDocument } from '../src/serializer.js';
import { isArray, isDict, isName, isRef, ref, type PdfDict, type PdfObject } from '../src/types.js';
import { buildManyPagesPdf, buildRawPdf } from './helpers/build-page-tree-pdf.js';

function objectMap(doc: Document): Map<number, PdfObject> {
  return new Map(Array.from(doc.objectEntries(), ([r, value]) => [r.num, value]));
}

describe('balanced output page tree', () => {
  it('bounds every level, preserves page order and parent links, and recounts the subtrees', () => {
    const source = Document.Open(buildManyPagesPdf(31, true, true));
    const objects = objectMap(source);
    ((objects.get(2) as PdfDict).get('Kids') as PdfObject[]).push(ref(999));
    const before = structuredClone(objects);
    const output = balancePageTree(objects, source.trailer, 3);
    const reopened = Document.Open(serializeDocument(output, source.trailer));
    const order: PdfObject[] = [];
    const depths = new Set<number>();
    function visit(node: PdfDict, depth: number): number {
      const type = node.get('Type');
      if (isName(type) && type.name === 'Page') {
        order.push(node.get('Sequence')!);
        depths.add(depth);
        return 1;
      }
      const kids = reopened.resolve(node.get('Kids'));
      if (!isArray(kids)) throw new Error('missing /Kids array');
      expect(kids.length).toBeLessThanOrEqual(3);
      let total = 0;
      for (const kid of kids) {
        const child = reopened.resolve(kid);
        if (!isRef(kid) || !isDict(child)) throw new Error('missing indirect child');
        expect(reopened.resolve(child.get('Parent'))).toBe(node);
        total += visit(child, depth + 1);
      }
      expect(node.get('Count')).toBe(total);
      return total;
    }
    expect(visit(reopened.resolve(reopened.catalog().get('Pages')) as PdfDict, 0)).toBe(31);
    expect(order).toEqual(Array.from({ length: 31 }, (_, i) => i));
    expect(depths.size).toBe(1);
    expect(objects).toEqual(before);
  });

  it('keeps nearest page attributes, shared resources and a destination across old branch boundaries', () => {
    const source = Document.Open(buildRawPdf([
      '<< /Type /Catalog /Pages 2 0 R /OpenAction [7 0 R /Fit] >>',
      '<< /Type /Pages /Kids [3 0 R 7 0 R] /Count 4 /Rotate 90 /MediaBox [0 0 300 500] >>',
      '<< /Type /Pages /Parent 2 0 R /Kids 8 0 R /Count 3 /MediaBox 9 0 R /CropBox [1 2 80 190] /Rotate 180 /Resources << /Marker 5 >> >>',
      '<< /Type /Page /Parent 3 0 R >>',
      '<< /Type /Page /Parent 3 0 R /Rotate 0 >>',
      '<< /Type /Page /Parent 3 0 R /Resources << /Marker 6 >> >>',
      '<< /Type /Page /Parent 2 0 R >>',
      '[4 0 R 5 0 R 6 0 R]',
      '[0 0 100 200]',
    ]));
    const objects = objectMap(source);
    const before = structuredClone(objects);
    const output = balancePageTree(objects, source.trailer, 2);
    const reopened = Document.Open(serializeDocument(output, source.trailer));
    const pages = reopened.Pages;
    expect(reopened.resolve(pages[2]!.Dict.get('Parent'))).toBe(reopened.resolve(pages[3]!.Dict.get('Parent')));
    const branchBox = [0, 0, 100, 200];
    const branchCrop = [1, 2, 80, 190];
    const rootBox = [0, 0, 300, 500];
    expect(pages.map(p => p.MediaBox)).toEqual([branchBox, branchBox, branchBox, rootBox]);
    expect(pages.map(p => p.CropBox)).toEqual([branchCrop, branchCrop, branchCrop, rootBox]);
    expect(pages.map(p => p.Rotate)).toEqual([180, 0, 180, 90]);
    expect(pages.map(p => p.Resources?.get('Marker'))).toEqual([5, 5, 6, undefined]);
    expect(pages[0]!.Resources).toBe(pages[1]!.Resources);
    const destination = reopened.catalog().get('OpenAction');
    expect(isArray(destination) && reopened.resolve(destination[0])).toBe(pages[3]!.Dict);
    expect(objects).toEqual(before);
  });

  it('refuses to discard extension data on a replaced intermediate node', () => {
    const source = Document.Open(buildRawPdf([
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Pages /Parent 2 0 R /Kids [4 0 R] /Count 1 /PrivateData 42 >>',
      '<< /Type /Page /Parent 3 0 R >>',
    ]));
    expect(() => balancePageTree(objectMap(source), source.trailer, 2)).toThrow(UnsupportedFeatureError);
  });

  it.each([false, true])('preserves both null entries and the values inherited past them (compressed %s)', compressed => {
    const source = Document.Open(buildRawPdf([
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R 7 0 R] /Count 3 /Rotate 180 /Resources << /Marker 11 >> >>',
      '<< /Type /Pages /Parent 2 0 R /Kids [4 0 R 5 0 R] /Count 2 /Rotate 90 /Resources << /Marker 22 >> >>',
      '<< /Type /Page /Parent 3 0 R /Rotate null /Resources 99 0 R >>',
      '<< /Type /Pages /Parent 3 0 R /Kids [6 0 R] /Count 1 /Rotate 98 0 R /Resources null >>',
      '<< /Type /Page /Parent 5 0 R >>',
      '<< /Type /Page /Parent 2 0 R >>',
    ]));
    const objects = balancePageTree(objectMap(source), source.trailer, 2);
    const reopened = Document.Open(serializeDocument(objects, source.trailer, { compressed }));

    // PDF readers skip null dictionary values (including missing references).
    // Page's getters also expose the source's nearest explicitly stated null.
    function nonNullValue(doc: Document, page: PdfDict, key: string): PdfObject {
      let node: PdfObject = page;
      while (isDict(node)) {
        const value = doc.resolve(node.get(key));
        if (value !== null) return value;
        node = doc.resolve(node.get('Parent'));
      }
      return null;
    }
    for (const doc of [source, reopened]) {
      expect(doc.Pages.map(p => p.Rotate)).toEqual([0, 0, 180]);
      expect(doc.Pages.map(p => p.Resources?.get('Marker'))).toEqual([undefined, undefined, 11]);
      expect(doc.Pages.map(p => nonNullValue(doc, p.Dict, 'Rotate'))).toEqual([90, 90, 180]);
      expect(doc.Pages.map(p => (nonNullValue(doc, p.Dict, 'Resources') as PdfDict).get('Marker')))
        .toEqual([22, 22, 11]);
    }
  });

  it.each(['shared child', 'cycle', 'wrong child type', 'wrong parent'] as const)(
    'refuses a %s without changing live pages', damage => {
      const source = Document.Open(buildManyPagesPdf(2));
      const objects = objectMap(source);
      const root = objects.get(2) as PdfDict;
      if (damage === 'wrong parent') (objects.get(3) as PdfDict).set('Parent', ref(4));
      else root.set('Kids', [ref(3), damage === 'wrong child type' ? 42 : ref(damage === 'shared child' ? 3 : 2)]);
      const before = structuredClone(objects);
      expect(() => balancePageTree(objects, source.trailer, 2)).toThrow(PdfParseError);
      expect(objects).toEqual(before);
    });
});
