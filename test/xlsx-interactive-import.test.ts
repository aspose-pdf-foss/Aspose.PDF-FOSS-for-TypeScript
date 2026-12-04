import { describe, expect, it } from 'vitest';
import { Document, LoadLimits, ResourceLimitError } from '../src/index.js';
import { isDict, isStream } from '../src/types.js';
import { buildXlsxImport } from './helpers/build-xlsx-import.js';

const interactive = { interactiveForms: true } as const;
const workbook = () => buildXlsxImport('<row r="2"><c r="A2"><v>7</v></c>'
  + '<c r="B2"><f>A2*3</f><v>21</v></c></row>');
const reopen = (doc: Document) => Document.Open(doc.Save());

describe('interactive worksheet import into an existing form', () => {
  it('keeps fields independent across imports and preserves existing terminal and branch names', () => {
    const doc = Document.New();
    doc.AddPage();
    doc.Form.AddTextField({ name: 'S2_A2', page: 1, rect: [20, 20, 60, 40], value: 'Original' });
    doc.Form.AddTextField({ name: 'S2_B2.child', page: 1, rect: [20, 50, 60, 70], value: 'Child' });
    const bytes = workbook();
    const first = doc.AddXlsx(bytes, interactive);
    const second = doc.AddXlsx(bytes, interactive);
    const saved = reopen(doc);
    const fields = saved.Form.Fields;
    expect(new Set(fields.map(f => f.FullName)).size).toBe(8);
    for (const [suffix, pages] of [['_2', first.pages], ['_3', second.pages]] as const) {
      const last = saved.Pages[pages.at(-1)!.Number - 1];
      for (const [address, value, readOnly] of [['A2', '7', false], ['B2', '21', true]] as const) {
        const field = saved.Form.Get('S2_' + address + suffix)!;
        expect(field.Value).toBe(value);
        expect(field.ReadOnly).toBe(readOnly);
        expect(field.Widgets).toHaveLength(1);
        const widget = field.Widgets[0];
        expect(saved.resolve(widget.get('P'))).toBe(last.Dict);
        expect(last.Annotations.some(a => a.Dict === widget)).toBe(true);
        const ap = saved.resolve(widget.get('AP'));
        expect(isDict(ap) && isStream(saved.resolve(ap.get('N')))).toBe(true);
      }
      expect(last.GetText().trim()).toBe('Last');
    }
    saved.Form.Get('S2_A2_2')!.Value = '13';
    const edited = reopen(saved);
    expect(['S2_A2', 'S2_A2_2', 'S2_A2_3', 'S2_B2.child'].map(n => edited.Form.Get(n)?.Value))
      .toEqual(['Original', '13', '7', 'Child']);
    expect(edited.Form.Get('S2_B2_2')?.Value).toBe('21');
  });

  it('keeps pages and widgets intact when the combined page tree exceeds the destination limit', () => {
    const doc = Document.New();
    doc.AddPage();
    doc.Form.AddTextField({ name: 'existing', page: 1, rect: [10, 10, 60, 30], value: 'Keep' });
    doc.loadLimits = LoadLimits.defaults.with({ maxObjects: 4 });
    expect(() => doc.AddXlsx(workbook(), { ...interactive, limits: LoadLimits.defaults }))
      .toThrow(ResourceLimitError);
    for (const result of [doc, reopen(doc)]) {
      expect(result.Pages).toHaveLength(1);
      expect(result.Form.Fields.map(f => [f.FullName, f.Value])).toEqual([['existing', 'Keep']]);
    }
  });

  it('leaves the destination pages and form intact when a later worksheet exceeds the grid limit', () => {
    const doc = Document.New();
    doc.AddPage();
    doc.Form.AddTextField({ name: 'existing', page: 1, rect: [10, 10, 60, 30], value: 'Keep' });
    const sparse = buildXlsxImport('<row r="1048576"><c r="XFD1048576"><v>1</v></c></row>');
    expect(() => doc.AddXlsx(sparse, { ...interactive, limits: LoadLimits.defaults.with({ maxContainerItems: 256 }) }))
      .toThrow(ResourceLimitError);
    const after = reopen(doc);
    expect(after.Pages).toHaveLength(1);
    expect(after.Form.Fields.map(f => [f.FullName, f.Value])).toEqual([['existing', 'Keep']]);
  });
});
