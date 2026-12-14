import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Document, LoadLimits, ResourceLimitError, makeEan13 } from '../src/index.js';
import { barcodeForm, sampleForm, scanlines } from './helpers/xfa-barcode-cases.js';

describe('XFA linear barcodes', () => {
  it('reproduces all 16 scanlines independently decoded by ZXing 3.5.3', () => {
    const golden = JSON.parse(readFileSync(new URL('./fixtures/barcode-zxing/xfa.json', import.meta.url), 'utf8'));
    const doc = sampleForm();
    const projected = scanlines(doc.GetXfaPages()[0]);
    doc.ConvertXfaToAcroForm();
    const converted = scanlines(Document.Open(doc.Save()).Pages[0]);
    const rows = [projected, converted].flatMap((samples, i) => samples.map(({ type, format, expected, bits }) => ({
      name: (i ? 'converted-' : 'projected-') + type, format, text: expected,
      sha256: createHash('sha256').update(bits).digest('hex'),
    })));
    expect(rows).toHaveLength(16);
    expect(rows).toEqual(golden);
  });

  it('bounds symbol construction before converting or replacing pages', () => {
    const input = barcodeForm('<field name="A" w="290pt" h="60pt"><ui><barcode type="code128"/></ui></field>',
      '<A>' + 'X'.repeat(250) + '</A>');
    const doc = Document.Open(input.Save(), { limits: LoadLimits.defaults.with({ maxContainerItems: 200 }) });
    const before = doc.Save();
    expect(() => doc.GetXfaPages()).toThrow(ResourceLimitError);
    expect(() => doc.ConvertXfaToAcroForm()).toThrow(ResourceLimitError);
    expect(Buffer.from(doc.Save()).equals(before)).toBe(true);
  });

  it('paints an unnamed field from its template value and narrows a wide module to fit', () => {
    const doc = barcodeForm(`<field w="95pt" h="40pt"><ui><barcode type="ean13" moduleWidth="3pt"/></ui>
      <value><text>5901234123457</text></value></field>`);
    const pages = doc.GetXfaPages();
    expect(pages).toHaveLength(1);
    const { width, data } = pages[0].ToPixels({ scale: 2 });
    const row = Array.from({ length: width }, (_, x) => data[4 * (70 * width + x)] < 128);
    expect([row.indexOf(true), row.lastIndexOf(true)]).toEqual([48, 237]);
    expect(pages[0].GetText()).toContain('5901234123457');
  });

  it('paints a calculated value only when conversion events are requested', () => {
    const doc = barcodeForm(`<field name="code" w="240pt" h="40pt"><ui><barcode type="code128"/></ui>
      <value><text>OLD</text></value><calculate><script>this.rawValue = 40 + 2</script></calculate></field>`);
    expect(doc.GetXfaPages()[0].GetText()).toContain('OLD');
    expect(doc.ConvertXfaToAcroForm({ evaluateEvents: true }).skipped).toEqual([]);
    expect(Document.Open(doc.Save()).Pages[0].GetText().trim()).toBe('42');
  });

  it('uses the even-parity EAN-13 digit on a nonzero prefix', () => {
    const bits = makeEan13('590123412345').modules.map((n, i) => String(1 - i % 2).repeat(n)).join('');
    // Prefix 5 selects LGGLLG. The first pair is L9 G0.
    expect(bits.slice(3, 17)).toBe('00010110100111');
  });

  it('projects barcode-only pages and preserves the source until conversion', () => {
    const doc = sampleForm();
    const before = doc.Save();
    const pages = doc.GetXfaPages();
    expect(pages).toHaveLength(1);
    expect(pages[0].GetText().trim()).toBe('');
    for (const { bits } of scanlines(pages[0])) expect(bits.indexOf('1')).toBe(48);
    expect(Buffer.from(doc.Save()).equals(before)).toBe(true);
    const report = doc.ConvertXfaToAcroForm();
    expect(report).toMatchObject({ skipped: [], pagesCreated: 1, chromePages: 1, xfaRemoved: true, fields: [] });
    expect(Document.Open(doc.Save()).Form.Fields).toHaveLength(0);
  });

  it('uses inherited options, updates after dataset edits and places text above or below the bars', () => {
    const doc = barcodeForm(`<proto><field id="style" w="290pt" h="60pt">
      <ui><barcode type="code3Of9" wideNarrowRatio="2" moduleWidth="2pt" textLocation="above"/></ui>
      <value><text>DEFAULT</text></value></field></proto>
      <field name="A" use="#style"><margin leftInset="10pt"/><caption reserve="20pt"/></field>
      <field name="B" use="#style"><ui><barcode textLocation="below"/></ui></field>`, '<A>FIRST</A>');
    const first = doc.GetXfaPages()[0];
    expect(first.GetText()).toContain('FIRST');
    doc.SetXfaDatasetValue('Form[0].A[0]', 'SECOND');
    const page = doc.GetXfaPages()[0];
    expect(page.GetText()).toContain('SECOND');
    expect(page.GetText()).toContain('DEFAULT');
    expect(first.GetText()).toContain('FIRST');
    const { data, width } = page.ToPixels();
    const ink = (x: number, y: number) => data[(y * width + x) * 4] < 128;
    // The start character begins narrow bar, wide space, narrow bar.
    expect([53, 54, 55, 56, 59, 60].map(x => ink(x, 60))).toEqual([false, true, true, false, false, true]);
    expect([ink(54, 26), ink(24, 86), ink(24, 140)]).toEqual([false, true, false]);
  });

  it('uses the saved scalar, but an explicitly empty dataset never falls back to the default', () => {
    const body = ['a', 'b'].map(n => `<field name="${n}" w="220pt" h="45pt">
      <ui><barcode type="code128"/></ui><value><text>DEFAULT</text></value></field>`).join('');
    const form = '<form><subform name="Form"><field name="a"><value><text>SAVED</text></value></field></subform></form>';
    const doc = barcodeForm(body, '<b/>', '', { form });
    const text = doc.GetXfaPages()[0].GetText();
    expect(text).toContain('SAVED');
    expect(text).not.toContain('DEFAULT');
  });

  it('keeps the placeholder for invalid, unsupported and invisible symbols', () => {
    const doc = barcodeForm(`<field name="bad" w="140pt" h="40pt"><ui><barcode type="ean13"/></ui></field>
      <field name="hidden" presence="invisible" w="140pt" h="40pt"><ui><barcode type="code128"/></ui></field>
      <field name="matrix" w="80pt" h="40pt"><ui><barcode type="pdf417"/></ui></field>`,
      '<bad>5901234123450</bad><hidden>SECRET</hidden><matrix>OTHER</matrix>');
    expect(doc.GetXfaPages()).toEqual([]);
    const report = doc.ConvertXfaToAcroForm();
    expect(report).toMatchObject({ xfaRemoved: false, pagesCreated: 0 });
    expect(report.skipped).toContainEqual(expect.objectContaining({ name: 'Form[0].bad[0]', reason: expect.stringMatching(/check digit/) }));
    expect(report.skipped).toContainEqual(expect.objectContaining({ name: 'Form[0].matrix[0]', reason: expect.stringMatching(/barcode/) }));
  });

  it('paints repeated values and a master barcode alongside an editable field', () => {
    const doc = barcodeForm(`<subform name="row" layout="tb"><occur max="-1"/>
      <field name="code" w="240pt" h="50pt"><ui><barcode type="code128"/></ui></field>
      <field name="note" w="100pt" h="20pt"><ui><textEdit/></ui></field></subform>`,
      '<row><code>FIRST</code></row><row><code>SECOND</code></row>',
      '<field name="master" x="30pt" y="460pt" w="240pt" h="40pt"><ui><barcode type="code128"/></ui><value><text>MASTER</text></value></field>');
    const report = doc.ConvertXfaToAcroForm();
    expect(report.skipped).toEqual([]);
    const saved = Document.Open(doc.Save());
    expect(saved.Form.Fields.map(f => f.FullName)).toEqual(['Form[0].row[0].note[0]', 'Form[0].row[1].note[0]']);
    for (const s of ['FIRST', 'SECOND', 'MASTER']) expect(saved.Pages[0].GetText()).toContain(s);
  });

  it('uses the saved barcode of each master instance on its own sheet', () => {
    const form = `<form><subform name="Form"><pageSet>${['FRONT', 'BACK'].map(s =>
      `<pageArea name="Page"><field name="id"><value><text>${s}</text></value></field></pageArea>`).join('')}
      </pageSet></subform></form>`;
    const doc = barcodeForm(`<subform name="row" layout="tb"><occur min="2" max="2"/>
      <field name="body" w="250pt" h="300pt"><ui><barcode type="code128" textLocation="none"/></ui>
      <value><text>BODY</text></value></field></subform>`, '',
      '<field name="id" x="30pt" y="460pt" w="200pt" h="45pt"><ui><barcode type="code3Of9"/></ui></field>', { form });
    expect(doc.GetXfaPages().map(p => p.GetText().trim())).toEqual(['FRONT', 'BACK']);
    expect(doc.ConvertXfaToAcroForm().skipped).toEqual([]);
    expect(Document.Open(doc.Save()).Pages.map(p => p.GetText().trim())).toEqual(['FRONT', 'BACK']);
  });
});
