import { describe, expect, it } from 'vitest';
import { Document, LoadLimits, ResourceLimitError } from '../src/index.js';
import type { PdfDict } from '../src/types.js';
import { buildXfaPdf, HIDDEN_POSITIONED_TEMPLATE, POSITIONED_TEMPLATE } from './helpers/build-xfa-pdf.js';
import { loadDynamicPdf } from './helpers/xfa-dynamic.js';

describe('read-only dynamic XFA pages', () => {
  it('reads both OPM 1644 sheets without replacing the placeholder or its packets', () => {
    const doc = Document.Open(loadDynamicPdf());
    const placeholder = doc.Pages[0];
    const acro = doc.resolve(doc.catalog().get('AcroForm')) as PdfDict;
    const packets = acro.get('XFA');
    const before = doc.Save();
    const pages = doc.GetXfaPages();
    expect(pages.map(page => page.Number)).toEqual([1, 2]);
    expect(pages[0].GetText()).toContain('CHILD CARE PROVIDER INFORMATION');
    expect(pages[1].GetText()).toContain('Signature of Provider');
    for (const page of pages) {
      const { width, height, data } = page.ToPixels({ scale: 0.5 });
      expect([width, height]).toEqual([306, 396]);
      expect(data.some(channel => channel < 128)).toBe(true);
    }
    expect(doc.Pages).toHaveLength(1);
    expect(doc.Pages[0]).toBe(placeholder);
    expect(placeholder.GetText()).toContain('Please wait');
    expect(doc.catalog().get('NeedsRendering')).toBe(true);
    expect(acro.get('XFA')).toBe(packets);
    expect(doc.Form.Fields).toHaveLength(0);
    expect(Buffer.from(doc.Save()).equals(before)).toBe(true);
  });

  it.each([true, false])('refreshes text and raster after dataset edits (single XDP %s)', singleStream => {
    const datasets = '<xfa:datasets xmlns:xfa="http://www.xfa.org/schema/xfa-data/1.0/"><xfa:data>'
      + '<form1><Page1><f1_01>First</f1_01></Page1></form1></xfa:data></xfa:datasets>';
    const doc = Document.Open(buildXfaPdf({ template: POSITIONED_TEMPLATE, needsRendering: true, datasets, singleStream }));
    const path = 'form1[0].Page1[0].f1_01[0]';
    const first = doc.GetXfaPages();
    expect(first[0].GetText()).toContain('First');
    const image = first[0].ToImage({ width: 306 });
    expect(doc.GetXfaPages()).toBe(first);
    expect(Object.isFrozen(first)).toBe(true);
    expect(Object.isFrozen(first[0])).toBe(true);
    expect(first[0]).not.toHaveProperty('Dict');
    doc.SetXfaDatasetValue(path, 'Replacement');
    const next = doc.GetXfaPages();
    expect(next[0].GetText()).toContain('Replacement');
    expect(Buffer.from(next[0].ToImage({ width: 306 })).equals(image)).toBe(false);
    expect(first[0].GetText()).toContain('First');
    doc.SetXfaDatasetImage(path, Uint8Array.of(42), 'image/png');
    expect(doc.GetXfaPages()).not.toBe(next);
  });

  it('leaves ordinary, hybrid and unplaceable forms to their PDF pages', () => {
    expect(Document.New().GetXfaPages()).toEqual([]);
    for (const options of [
      { template: POSITIONED_TEMPLATE },
      { template: POSITIONED_TEMPLATE, needsRendering: true, acroFieldObjects: ['{HYBRID}'] },
      { template: HIDDEN_POSITIONED_TEMPLATE, needsRendering: true },
    ]) {
      const doc = Document.Open(buildXfaPdf(options));
      expect(doc.GetXfaPages()).toEqual([]);
      expect(doc.Pages).toHaveLength(1);
    }
  });

  it('enforces the source layout budget before materializing repeated pages', () => {
    const template = POSITIONED_TEMPLATE.replace('<pageSet>', '<pageSet><pageArea name="Cover">'
      + '<occur max="110"/><medium short="8.5in" long="11in"/></pageArea>');
    const doc = Document.Open(buildXfaPdf({ template, needsRendering: true }),
      { limits: LoadLimits.defaults.with({ maxContainerItems: 100 }) });
    expect(() => doc.GetXfaPages()).toThrow(ResourceLimitError);
    expect(doc.Pages).toHaveLength(1);
  });

  it('skips a hybrid before decoding its oversized template', () => {
    const template = POSITIONED_TEMPLATE.replace('<template>', '<template>' + '<extra/>'.repeat(120));
    const doc = Document.Open(buildXfaPdf({ template, needsRendering: true, acroFieldObjects: ['{HYBRID}'] }),
      { limits: LoadLimits.defaults.with({ maxContainerItems: 100 }) });
    expect(doc.GetXfaPages()).toEqual([]);
  });
});
