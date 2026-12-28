import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { serializeDocument } from '../src/serializer.js';
import { Document } from '../src/document.js';
import { decodeStream, encodeFilter, filterList } from '../src/filters.js';
import { PdfDict, PdfObject, PdfStream, isDict, isStream, isName, name, ref } from '../src/types.js';
import { UnsupportedFeatureError } from '../src/errors.js';
import { buildStreamFilterDoc } from './helpers/build-streamfilter-pdf.js';

const hex = (u: Uint8Array) => Buffer.from(u).toString('hex');

/** All streams in a reopened document's object map. */
function streamsOf(doc: Document): PdfStream[] {
  const objs = (doc as any).objects as Map<number, PdfObject>;
  return [...objs.values()].filter(isStream) as PdfStream[];
}
/** typeName helper mirroring the source. */
function typeName(s: PdfStream): string | undefined {
  const t = s.dict.get('Type');
  return isName(t) ? t.name : undefined;
}

const TARGETS = ['ASCII85Decode', 'ASCIIHexDecode', 'LZWDecode', 'RunLengthDecode'] as const;
const ARMOR = new Set(['ASCII85Decode', 'ASCIIHexDecode']);

describe('Save({ streamFilter })', () => {
  // Expected decoded payloads of the three ELIGIBLE streams (content, Fx1, Fx2).
  const expected = new Set([
    hex(new TextEncoder().encode('BT /F1 12 Tf 10 10 Td (FLATE-CONTENT-STREAM) Tj ET')),
    hex(new TextEncoder().encode('UNCOMPRESSED-XOBJECT-BODY')),
    hex(Uint8Array.from([10, 20, 30, 40, 50, 60, 70, 80])),
  ]);

  for (const target of TARGETS) {
    it(`re-encodes eligible streams to ${target} and re-opens byte-identical`, () => {
      const { objects, trailer } = buildStreamFilterDoc();
      const re = Document.Open(serializeDocument(objects, trailer, { streamFilter: target }));
      const streams = streamsOf(re);

      // Eligible streams: DCT + Metadata are excluded; the other three re-encoded.
      const eligible = streams.filter((s) => {
        const { names } = filterList(s);
        return typeName(s) !== 'Metadata' && !names.includes('DCTDecode');
      });
      const actual = new Set(eligible.map((s) => hex(decodeStream(s))));
      expect(actual).toEqual(expected);

      for (const s of eligible) {
        const { names } = filterList(s);
        if (ARMOR.has(target)) {
          expect(names[0]).toBe(target);                 // armored on top
          expect([...s.raw].every((b) => b < 0x80)).toBe(true); // 7-bit clean
        } else {
          expect(names).toEqual([target]);               // replaced
        }
      }

      // DCT image untouched.
      const dct = streams.find((s) => filterList(s).names.includes('DCTDecode'))!;
      expect(hex(dct.raw)).toBe(hex(Uint8Array.from([0xff, 0xd8, 0xff, 0xd9])));
      // Metadata untouched (no filter, original bytes).
      const meta = streams.find((s) => typeName(s) === 'Metadata')!;
      expect(filterList(meta).names).toEqual([]);
      expect(decodeStream(meta)).toEqual(
        new TextEncoder().encode('<?xpacket?><x:xmpmeta>title</x:xmpmeta>'));
    });
  }

  it('sequences filter-then-encrypt: ASCII85 + encrypt re-opens byte-identical', () => {
    const { objects, trailer } = buildStreamFilterDoc();
    const bytes = serializeDocument(objects, trailer, {
      streamFilter: 'ASCII85Decode', encrypt: { userPassword: 'u' },
    });
    const re = Document.Open(bytes, { password: 'u' });
    const eligible = streamsOf(re).filter((s) => {
      const { names } = filterList(s);
      return typeName(s) !== 'Metadata' && !names.includes('DCTDecode');
    });
    expect(new Set(eligible.map((s) => hex(decodeStream(s))))).toEqual(expected);
  });

  it('throws when combined with linearized output', () => {
    const { objects, trailer } = buildStreamFilterDoc();
    expect(() => serializeDocument(objects, trailer, {
      streamFilter: 'ASCII85Decode', linearized: true,
    })).toThrow(UnsupportedFeatureError);
  });
});

describe('full saves with indirect stream entries (nvw9)', () => {
  function xobject(doc: Document, key: string): PdfStream {
    const resources = doc.resolve(doc.Pages[0].Resources?.get('XObject'));
    const stream = isDict(resources) ? doc.resolve(resources.get(key)) : null;
    if (!isStream(stream)) throw new Error(`Missing XObject ${key}`);
    return stream;
  }

  for (const streamFilter of [...TARGETS, 'BrotliDecode'] as const) {
    it.each([false, true])(`${streamFilter} preserves predictor samples (indirect chain=%s)`, chain => {
      const { objects, trailer } = buildStreamFilterDoc();
      const form = objects.get(8) as PdfStream;
      const params = form.dict.get('DecodeParms') as PdfDict;
      objects.set(41, params);
      const inner = streamFilter === 'ASCIIHexDecode' ? 'ASCII85Decode' : 'ASCIIHexDecode';
      if (chain) {
        objects.set(42, name('FlateDecode'));
        objects.set(43, [name(inner), ref(42)]);
        objects.set(44, [null, ref(41)]);
        objects.set(45, 12);
        objects.set(46, 8);
        params.set('Predictor', ref(45));
        params.set('Columns', ref(46));
        form.dict.set('Filter', ref(43));
        form.dict.set('DP', ref(44));
        form.dict.delete('DecodeParms');
        objects.set(8, { ...form, raw: encodeFilter(inner, form.raw) });
      } else {
        form.dict.set('DecodeParms', ref(41));
      }
      const doc = Document.Open(serializeDocument(objects, trailer));
      const saved = Document.Open(doc.Save({ streamFilter, compressed: chain }));
      const out = xobject(saved, 'Fx2');
      const resolve = (v: PdfObject | undefined) => saved.resolve(v);
      expect([...decodeStream(out, { resolve })]).toEqual([10, 20, 30, 40, 50, 60, 70, 80]);
      const { names, parms } = filterList(out, resolve);
      const original = chain ? [inner, 'FlateDecode'] : ['FlateDecode'];
      expect(names).toEqual(ARMOR.has(streamFilter) ? [streamFilter, ...original] : [streamFilter]);
      expect(out.dict.has('DP')).toBe(false);
      if (ARMOR.has(streamFilter)) {
        expect(parms.map(p => p?.get('Predictor'))).toEqual(
          chain ? [undefined, undefined, 12] : [undefined, 12]);
      } else {
        expect(out.dict.has('DecodeParms')).toBe(false);
      }
    });

    it(`${streamFilter} skips an indirect JPEG filter, unknown chain member and metadata type`, () => {
      const { objects, trailer } = buildStreamFilterDoc();
      const jpeg = readFileSync(new URL('./fixtures/jpeg/testorig-prog.jpg', import.meta.url));
      const image = objects.get(9) as PdfStream;
      image.dict.set('Width', 227);
      image.dict.set('Height', 149);
      objects.set(9, { ...image, raw: jpeg });
      const doc = Document.Open(serializeDocument(objects, trailer));
      const im = xobject(doc, 'Im0');
      im.dict.set('Filter', doc.allocObject(name('DCTDecode')));
      const fx = xobject(doc, 'Fx1');
      fx.dict.set('Filter', [doc.allocObject(name('VendorFilter'))]);
      const meta = doc.resolve(doc.catalog().get('Metadata')) as PdfStream;
      meta.dict.set('Type', doc.allocObject(name('Metadata')));

      const saved = Document.Open(doc.Save({ streamFilter }));
      const [savedImage] = saved.Pages[0].Images;
      expect.soft(savedImage.Filter).toBe('DCTDecode');
      const savedForm = xobject(saved, 'Fx1');
      expect.soft(filterList(savedForm, v => saved.resolve(v)).names).toEqual(['VendorFilter']);
      const savedMeta = saved.resolve(saved.catalog().get('Metadata')) as PdfStream;
      expect(savedMeta.dict.has('Filter')).toBe(false);
      expect(hex(savedImage.RawData)).toBe(hex(jpeg));
      expect(savedForm.raw).toEqual(fx.raw);
      expect(savedMeta.raw).toEqual(meta.raw);
    });
  }
});

describe('public surface', () => {
  it('accepts a StreamFilterName-typed option through the barrel export', () => {
    // The `StreamFilterName` type is re-exported from the package barrel; this
    // reference proves it compiles. serializeDocument stays a direct import.
    const target: import('../src/index.js').StreamFilterName = 'ASCII85Decode';
    const { objects, trailer } = buildStreamFilterDoc();
    expect(serializeDocument(objects, trailer, { streamFilter: target }).length)
      .toBeGreaterThan(0);
  });
});
