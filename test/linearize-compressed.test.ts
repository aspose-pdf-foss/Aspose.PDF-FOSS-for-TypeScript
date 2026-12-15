import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Document, verifyLinearization } from '../src/index.js';
import { serializeDocument } from '../src/serializer.js';
import { isRef, name, ref, type PdfDict, type PdfObject } from '../src/types.js';
import { readXref, readXrefStream } from '../src/xref.js';
import { inheritedAttributesDoc, packedSectionsDoc, singlePageDoc } from './helpers/build-linear-fixtures.js';

const options = { compressed: true, linearized: true };
const write = ({ objects, trailer } = packedSectionsDoc()) => serializeDocument(objects, trailer, options);
const latin = (bytes: Uint8Array) => Buffer.from(bytes).toString('latin1');

function checkReopened(bytes: Uint8Array) {
  expect(Document.Preflight(bytes).findings).toEqual([]);
  expect(verifyLinearization(bytes)).toEqual({ linearized: true, errors: [] });
  const doc = Document.Open(bytes);
  expect(doc.IsLinearized).toBe(true);
  expect(doc.recovery).toBeUndefined();
  expect(doc.GetMetadata().title).toBe('Sections');
  expect(doc.Pages.map(p => p.GetText().trim())).toEqual(['Page 1', 'Page 2', 'Page 3']);
  return doc;
}

describe('compressed Fast Web View', () => {
  it('packs each section separately and counts shared containers once', () => {
    const bytes = write(), doc = checkReopened(bytes);
    const { entries, trailer } = readXref(bytes);
    function container(value: PdfObject | undefined) {
      const entry = isRef(value) && entries.get(value.num);
      if (!entry || entry.type !== 'compressed') throw new Error('expected a packed object');
      return entry.streamObj;
    }
    const fonts = doc.Pages.map(page => page.Resources!.get('Font'));
    const [first, second, third] = fonts.map(container);
    const dictionaries = fonts.map(font => doc.resolve(font) as PdfDict);
    expect(dictionaries.map(d => container(d.get('F1')))).toEqual([first, first, first]);
    const later = container(dictionaries[1].get('F2'));
    expect(container(dictionaries[2].get('F3'))).toBe(later);
    expect(new Set([first, second, third, later]).size).toBe(4);
    for (const key of ['Root', 'Info']) {
      const value = trailer.get(key);
      expect(isRef(value) && entries.get(value.num)?.type).toBe('offset');
    }
    const again = doc.Save(options);
    expect(checkReopened(again).ID).toEqual(doc.ID);
    expect(checkReopened(doc.Save({ linearized: true })).ID).toEqual(doc.ID);
  });

  it('retrieves page one including its font using only the prefix through /E', () => {
    const bytes = write(), head = latin(bytes.subarray(0, 256));
    const end = Number(/\/E (\d+)/.exec(head)![1]);
    const start = head.indexOf('endobj\n') + 'endobj\n'.length;
    const prefix = Buffer.from(bytes.subarray(0, end));
    const front = readXrefStream(prefix, start);
    expect(front.trailer.get('Prev')).toBeGreaterThan(end);
    expect([...front.entries.values()].filter(e => e.type === 'compressed')).toHaveLength(2);
    for (const entry of front.entries.values()) {
      if (entry.type === 'offset') expect(entry.offset).toBeLessThan(end);
      if (entry.type === 'compressed') expect(front.entries.get(entry.streamObj)?.type).toBe('offset');
    }
    // Disconnect the unavailable second xref and supply only a local footer.
    const prev = /\/Prev\s+\d+/.exec(latin(prefix))!;
    prefix.fill(32, prev.index, prev.index + prev[0].length);
    const partial = Document.Open(Buffer.concat([prefix, Buffer.from(`startxref\n${start}\n%%EOF\n`)]));
    expect(partial.recovery).toBeUndefined();
    const page = partial.Pages[0];
    expect(page.GetText().trim()).toBe('Page 1');
    const fonts = partial.resolve(page.Resources!.get('Font')) as PdfDict;
    expect((partial.resolve(fonts.get('F1')) as PdfDict).get('BaseFont')).toEqual(name('Helvetica'));
  });

  it('splits a large page section and keeps catalog-only data in the main xref', () => {
    const live = packedSectionsDoc(), { objects } = live;
    (objects.get(40) as PdfDict).set('ViewerPreferences', ref(42));
    objects.set(42, new Map([['HideToolbar', true]]));
    const fonts = objects.get(12) as PdfDict;
    for (let i = 0; i < 1005; i++) {
      fonts.set('Extra' + i, ref(50 + i));
      objects.set(50 + i, new Map(objects.get(3) as PdfDict));
    }
    const bytes = write(live);
    const doc = checkReopened(bytes);
    const { entries, revisions } = readXref(bytes);
    const front = readXrefStream(bytes, revisions[1].xrefOffset);
    const groups = new Set<number>();
    for (const entry of front.entries.values()) if (entry.type === 'compressed') groups.add(entry.streamObj);
    expect(groups.size).toBe(2);
    const prefs = doc.catalog().get('ViewerPreferences');
    expect(isRef(prefs) && entries.get(prefs.num)?.type).toBe('compressed');
    expect(isRef(prefs) && front.entries.has(prefs.num)).toBe(false);
    expect(bytes.length).toBeLessThan(serializeDocument(objects, live.trailer, { linearized: true }).length);
  });

  it('preserves inherited resources and raises only the saved version to 1.5', async () => {
    const { objects, trailer } = inheritedAttributesDoc();
    (objects.get(1) as PdfDict).set('Version', name('1.4'));
    const doc = Document.Open(serializeDocument(objects, trailer));
    const before = structuredClone([...doc.objectEntries()]);
    const bytes = doc.Save(options);
    expect(await doc.SaveAsync(options)).toEqual(bytes);
    expect([...doc.objectEntries()]).toEqual(before);
    expect(latin(bytes.subarray(0, 8))).toBe('%PDF-1.5');
    const reopened = Document.Open(bytes);
    expect(reopened.Version).toBe('1.5');
    expect(reopened.Pages.map(p => p.Rotate)).toEqual([180, 180, 90, 0]);
    expect(verifyLinearization(bytes).errors).toEqual([]);
  });

  it('supports a single page without any eligible members or an empty ObjStm', () => {
    const bytes = write(singlePageDoc());
    expect(latin(bytes)).not.toContain('/ObjStm');
    expect(verifyLinearization(bytes).errors).toEqual([]);
    expect(Document.Open(bytes).Pages).toHaveLength(1);
  });

  it('reports a damaged type-2 row even when all direct object offsets are correct', () => {
    const bytes = write(), text = latin(bytes);
    const start = Number(/startxref\s+(\d+)\s+%%EOF\s*$/.exec(text)![1]);
    const data = text.indexOf('stream\n', start) + 7;
    const entries = [...readXrefStream(bytes, start).entries.values()];
    const row = entries.findIndex(entry => entry.type === 'compressed');
    expect(row).toBeGreaterThan(0);
    bytes[data + row * 7 + 6] ^= 1;
    expect(verifyLinearization(bytes).errors.length).toBeGreaterThan(0);
  });

  it.runIf(spawnSync('qpdf', ['--version']).status === 0)('passes qpdf syntax and hint checks before reopening', () => {
    const dir = mkdtempSync(join(tmpdir(), 'linearized-'));
    try {
      const file = join(dir, 'packed.pdf');
      writeFileSync(file, write());
      for (const flag of ['--check', '--check-linearization']) {
        const result = spawnSync('qpdf', [flag, file], { encoding: 'utf8' });
        expect(result.status, result.stdout + result.stderr).toBe(0);
      }
      checkReopened(readFileSync(file));
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
