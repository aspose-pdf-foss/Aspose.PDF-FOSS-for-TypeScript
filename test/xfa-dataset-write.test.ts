import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Document, PdfParseError } from '../src/index.js';
import { encodeStream } from '../src/filters.js';
import { inflateStream } from '../src/flate.js';
import { isStream, name, type PdfArray, type PdfDict, type PdfObject, type PdfStream } from '../src/types.js';
import { nsAttr, nsFind, parseNsXml } from '../src/xmlns.js';
import { buildXfaPdf, POSITIONED_TEMPLATE } from './helpers/build-xfa-pdf.js';

const config = "<config><!-- preserve spacing --><setting v='&#65;'/></config>";
const firstRow = "<row id='one'><part><![CDATA[A&B]]></part></row>";
const datasets = '<xfa:datasets xmlns:xfa="http://www.xfa.org/schema/xfa-data/1.0/"><xfa:data>' +
  '<order>' + firstRow + '\r\n<!-- two --><row><part>A&amp;B</part></row>' +
  '<photo xfa:contentType="image/jpeg">AA==</photo></order></xfa:data></xfa:datasets>';
const part = 'order[0].row[1].part[0]';
const photo = 'order[0].photo[0]';
const spec = { template: POSITIONED_TEMPLATE, datasets, extra: { config } };

function acro(doc: Document): PdfDict {
  return doc.resolve(doc.catalog().get('AcroForm')) as PdfDict;
}

function payload(doc: Document, entry: PdfObject | undefined): string {
  const stream = doc.resolve(entry) as PdfStream;
  return new TextDecoder().decode(inflateStream(stream, { resolve: o => doc.resolve(o) }));
}

describe('native XFA dataset writes', () => {
  it('uses the namespace inherited from the XDP preamble when replacing a referenced image', () => {
    const header = '<x:xdp xmlns:x="http://ns.adobe.com/xdp/" xmlns:d="http://www.xfa.org/schema/xfa-data/1.0/">';
    const xml = '<d:datasets><d:data><photo d:contentType="image/jpeg" d:transferEncoding="cdata" href="#old"/></d:data></d:datasets>';
    const doc = Document.Open(buildXfaPdf({ template: '', datasets: xml, extra: { preamble: header } }));
    const entries = doc.resolve(acro(doc).get('XFA')) as PdfArray;
    entries.unshift(...entries.splice(2, 2));
    doc.SetXfaDatasetImage('photo[0]', Uint8Array.of(42), 'image/png');
    const reopened = Document.Open(doc.Save());
    const packets = reopened.resolve(acro(reopened).get('XFA')) as PdfArray;
    expect(payload(reopened, packets[1])).toBe(header);
    const body = payload(reopened, packets[3]);
    const root = parseNsXml(Buffer.from(header + body + '</x:xdp>'), undefined, { completeDocument: true });
    const photo = nsFind(root, '', 'photo')!;
    expect(nsAttr(photo, 'http://www.xfa.org/schema/xfa-data/1.0/', 'contentType')).toBe('image/png');
    expect(nsAttr(photo, 'http://www.xfa.org/schema/xfa-data/1.0/', 'transferEncoding')).toBeUndefined();
    expect(photo.text).toBe('Kg==');
  });

  it.each([true, false])('saves a repeated scalar and an embedded image (single XDP stream %s)', singleStream => {
    const original = buildXfaPdf({ ...spec, singleStream });
    const png = readFileSync(new URL('./fixtures/svg-input/icon.png', import.meta.url));
    const doc = Document.Open(original);
    doc.SetXfaDatasetValue(part, '緑 < A&B');
    doc.SetXfaDatasetImage(photo, png, 'image/png');
    for (const incremental of [false, true]) {
      const saved = doc.Save({ incremental });
      if (incremental) expect(saved.subarray(0, original.length)).toEqual(original);
      const reopened = Document.Open(saved);
      expect(reopened.Revisions).toHaveLength(incremental ? 2 : 1);
      expect(reopened.GetXfaDatasetFields().map(f => [f.dataPath, f.value])).toEqual([
        ['order[0].row[0].part[0]', 'A&B'], [part, '緑 < A&B'], [photo, png.toString('base64')],
      ]);
      const xfa = reopened.resolve(acro(reopened).get('XFA'));
      let xml: string;
      if (singleStream) {
        xml = payload(reopened, xfa);
        expect(xml).toContain(POSITIONED_TEMPLATE);
        expect(xml).toContain(config);
      } else {
        expect(xfa).toHaveLength(6);
        const packets = xfa as PdfArray;
        expect(payload(reopened, packets[1])).toBe(POSITIONED_TEMPLATE);
        xml = payload(reopened, packets[3]);
        expect(payload(reopened, packets[5])).toBe(config);
      }
      expect(xml).toContain(firstRow + '\r\n<!-- two --><row>');
      const picture = nsFind(parseNsXml(new TextEncoder().encode(xml)), '', 'photo');
      expect(nsAttr(picture, 'http://www.xfa.org/schema/xfa-data/1.0/', 'contentType')).toBe('image/png');
      expect(Buffer.from(picture!.text, 'base64')).toEqual(png);
    }
  });

  it('leaves the matching Adobe W-9 widget value and normal appearance intact', () => {
    const form = Document.Open(readFileSync(new URL('./fixtures/xfa/irs-fw9.pdf', import.meta.url)));
    const som = 'topmostSubform[0].Page1[0].f1_01[0]';
    const path = 'topmostSubform[0].f1_01[0]';
    const field = form.Form.Get(som)!;
    field.Value = 'Widget copy';
    field.GenerateAppearance();
    const appearance = (doc: Document): string => {
      const widget = doc.Form.Get(som)!.Widgets[0];
      const ap = doc.resolve(widget.get('AP')) as PdfDict;
      return payload(doc, ap.get('N'));
    };
    const before = appearance(form);
    expect(before.length).toBeGreaterThan(0);
    const doc = Document.Open(form.Save());
    doc.SetXfaDatasetValue(path, 'Dataset copy');
    const reopened = Document.Open(doc.Save({ incremental: true }));
    expect(reopened.GetXfaDatasetFields().find(f => f.dataPath === path))
      .toEqual({ dataPath: path, value: 'Dataset copy', boundNames: [som] });
    expect(reopened.Form.Get(som)!.Value).toBe('Widget copy');
    expect(appearance(reopened)).toBe(before);
  });

  it('isolates the selected packet when its stream and indirect packet array have other references', () => {
    const form = Document.Open(buildXfaPdf(spec));
    const packets = form.resolve(acro(form).get('XFA')) as PdfArray;
    packets.push(name('originalData'), packets[3]);
    const shared = form.allocObject(packets);
    acro(form).set('XFA', shared);
    form.catalog().set('OriginalXFA', shared);
    const doc = Document.Open(form.Save());
    doc.SetXfaDatasetValue(part, 'updated');
    const reopened = Document.Open(doc.Save({ incremental: true }));
    const edited = reopened.resolve(acro(reopened).get('XFA')) as PdfArray;
    expect(payload(reopened, edited[3])).toContain('<part>updated</part>');
    expect(payload(reopened, edited[7])).toBe(datasets);
    const archived = reopened.resolve(reopened.catalog().get('OriginalXFA')) as PdfArray;
    expect(payload(reopened, archived[3])).toBe(datasets);
  });

  it.each(['DecodeParms', 'DP'])('updates the decoded length of a predictor-filtered packet with /%s', parms => {
    const form = Document.Open(buildXfaPdf(spec));
    const packets = form.resolve(acro(form).get('XFA')) as PdfArray;
    const original = Buffer.from(datasets);
    // PNG predictor 15 with one unfiltered row. Reusing these DecodeParms on
    // plain XML skips its first byte, which makes the saved data unreadable.
    const filtered = encodeStream(Buffer.concat([Buffer.of(0), original]), 'FlateDecode');
    filtered.dict.set(parms, new Map([['Predictor', 15], ['Columns', original.length]]));
    filtered.dict.set('DL', original.length);
    filtered.dict.set('ProducerTag', name('Designer'));
    packets[3] = form.allocObject(filtered);
    const doc = Document.Open(form.Save());
    doc.SetXfaDatasetValue(part, 'new text');
    const reopened = Document.Open(doc.Save({ incremental: true }));
    const entries = reopened.resolve(acro(reopened).get('XFA')) as PdfArray;
    const edited = reopened.resolve(entries[3]) as PdfStream;
    const expected = datasets.replace('<part>A&amp;B</part>', '<part>new text</part>');
    expect(payload(reopened, edited)).toBe(expected);
    expect(edited.dict.get('DL')).toBe(Buffer.byteLength(expected));
    expect(edited.dict.get('ProducerTag')).toEqual(name('Designer'));
  });

  it('keeps superseded unsaved values out of the incremental revision', () => {
    const original = buildXfaPdf(spec);
    const doc = Document.Open(original);
    doc.SetXfaDatasetValue(part, 'superseded draft');
    doc.SetXfaDatasetValue(part, 'published value');
    const saved = doc.Save({ incremental: true });
    const delta = new TextDecoder().decode(saved.subarray(original.length));
    expect(delta).not.toContain('superseded draft');
    const reopened = Document.Open(saved);
    for (const [, obj] of reopened.objectEntries()) {
      if (isStream(obj)) expect(payload(reopened, obj)).not.toContain('superseded draft');
    }
    expect(reopened.GetXfaDatasetFields().find(f => f.dataPath === part)?.value).toBe('published value');
  });

  it('leaves the full PDF and incremental delta unchanged after invalid writes', () => {
    const original = buildXfaPdf(spec);
    const doc = Document.Open(original);
    const full = doc.Save();
    expect(() => doc.SetXfaDatasetValue('order[0].row[2].part[0]', 'added')).toThrow(RangeError);
    expect(() => doc.SetXfaDatasetImage(photo, Uint8Array.of(1), 'text/plain')).toThrow(TypeError);
    expect(doc.Save()).toEqual(full);
    const delta = doc.Save({ incremental: true }).subarray(original.length);
    expect(new TextDecoder().decode(delta)).not.toMatch(/\d+ \d+ obj/);
  });

  it.each([true, false])('rejects duplicate dataset packets without modifying the PDF (single XDP stream %s)', singleStream => {
    const form = Document.Open(buildXfaPdf({ ...spec, singleStream,
      extra: singleStream ? { duplicate: datasets } : { config } }));
    if (!singleStream) {
      const packets = form.resolve(acro(form).get('XFA')) as PdfArray;
      packets.push(name('datasets'), packets[3]);
    }
    const doc = Document.Open(form.Save());
    const full = doc.Save();
    expect(() => doc.SetXfaDatasetValue(part, 'ambiguous')).toThrow(PdfParseError);
    expect(doc.Save()).toEqual(full);
  });
});
