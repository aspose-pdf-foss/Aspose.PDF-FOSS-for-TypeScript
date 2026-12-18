import { describe, expect, it } from 'vitest';
import { Document, PageFormat, type Field, type FieldAppearanceOptions, type Rect } from '../src/index.js';
import { parseContentStream } from '../src/content.js';
import { type PdfDict, type PdfStream } from '../src/types.js';

const init = { name: 'sample', page: 1, rect: [10, 10, 110, 70] as Rect, fontSize: 20, value: 'Hgj' };
function blank() {
  const doc = Document.New();
  doc.AddPage(PageFormat.custom(120, 80));
  return doc;
}

function appearance(field: Field, index = 0) {
  const ap = field.Document.resolve(field.Widgets[index].get('AP')) as PdfDict;
  return field.Document.resolve(ap.get('N')) as PdfStream;
}

function moves(field: Field, index = 0) {
  return parseContentStream(appearance(field, index).raw).filter(op => op.operator === 'Td').map(op => op.operands);
}

// Measure actual ink in PDF coordinates, including the descenders.
function ink(doc: Document) {
  const { data, width, height, stride } = doc.Pages[0].ToPixels({ scale: 2 });
  let low = height, high = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (data[y * stride + 4 * x] < 128) {
      low = Math.min(low, height - 1 - y);
      high = Math.max(high, height - y);
    }
  }
  expect(high).toBeGreaterThan(low);
  return [low / 2, high / 2];
}

describe('vertical alignment of field appearances', () => {
  it.each([
    ['top', 43.64, 59], ['center', 24.89, 40], ['bottom', 6.14, 21],
  ] as const)('renders %s with Helvetica ascenders and descenders and keeps it through flattening', (valign, y, mid) => {
    const doc = blank();
    const field = doc.Form.AddTextField(init);
    field.GenerateAppearance({ valign });
    expect(moves(field)[0][0]).toBe(2);
    expect(moves(field)[0][1]).toBeCloseTo(y, 4);
    const live = Document.Open(doc.Save());
    const [low, high] = ink(live);
    expect(low).toBeGreaterThanOrEqual(10);
    expect(high).toBeLessThanOrEqual(70);
    expect(high - low).toBeGreaterThan(14);
    expect(Math.abs((low + high) / 2 - mid)).toBeLessThan(2);
    expect(live.Form.Get('sample')!.Flatten({ valign })).toBe(1);
    const flat = Document.Open(live.Save());
    expect(flat.Pages[0].Annotations).toHaveLength(0);
    expect(flat.Pages[0].GetText()).toContain('Hgj');
    expect(ink(flat)).toEqual([low, high]);
  });

  it('uses the appearance font and each rotated widget’s local padded height', () => {
    const doc = blank();
    const field = doc.Form.AddTextField({ ...init, font: 'Times-Roman', fontSize: 10,
      rotate: 90, borderColor: [0, 0, 0], borderWidth: 3 });
    field.AttachWidget({ page: 1, rect: [10, 10, 50, 70] });
    doc.Form.GenerateAppearances({ valign: 'top' });
    expect(appearance(field).dict.get('Matrix')).toEqual([0, 1, -1, 0, 100, 0]);
    expect(moves(field)[0][1]).toBeCloseTo(88.17, 4);
    expect(moves(field, 1)[0][1]).toBeCloseTo(28.17, 4);
    expect(Buffer.from(appearance(field, 1).raw).toString()).toContain('3 3 54 34 re W n');
    field.GenerateAppearance({ valign: 'bottom' });
    expect(moves(field)[0][1]).toBeCloseTo(7.17, 4);
  });

  it('aligns the entire comb row and combo display, leaving multiline layout unchanged', () => {
    const doc = blank(), form = doc.Form;
    const comb = form.AddTextField({ ...init, comb: true, maxLen: 4 });
    const combo = form.AddComboBox({ ...init, name: 'choice', options: ['Hgj'] });
    const multi = form.AddTextField({ ...init, name: 'lines', multiline: true, value: 'H\ng' });
    const before = appearance(multi).raw;
    form.GenerateAppearances({ valign: 'bottom' });
    expect(moves(comb).map(op => op[1])).toEqual([6.14, 0, 0]);
    expect(moves(combo)[0][1]).toBeCloseTo(6.14, 4);
    expect(appearance(multi).raw).toEqual(before);
  });

  it('reduces padding before clipping an oversized line at the inner border', () => {
    const doc = blank();
    const f = doc.Form.AddTextField({ ...init, fontSize: 10, rect: [10, 20, 110, 34],
      borderColor: [1, 0, 0], borderWidth: 2 });
    f.GenerateAppearance({ valign: 'bottom' });
    // 10pt of usable height leaves 0.75pt around a 9.25pt metric box.
    expect(moves(f)[0][1]).toBeCloseTo(4.445, 4);
    f.SetStyle({ fontSize: 24 });
    f.GenerateAppearance({ valign: 'top' });
    const [low, high] = ink(doc);
    expect(low).toBeGreaterThanOrEqual(22);
    expect(high).toBeLessThanOrEqual(32);
    expect(high - low).toBeGreaterThan(5);
  });

  it('combines form-wide flattening with formatting and the requested baseline', () => {
    const doc = blank();
    doc.Form.AddTextField({ ...init, value: '12', actions: {
      format: { type: 'javascript', script: 'AFNumber_Format(2, 0, 0, 0, "$", true);' },
    } });
    expect(doc.FlattenForm({ format: true, valign: 'top' })).toBe(1);
    const flat = Document.Open(doc.Save());
    expect(flat.Pages[0].GetText()).toContain('$12.00');
    expect(ink(flat)[0]).toBeGreaterThan(48);
  });

  it('keeps the original optical center by default and restores it on regeneration', () => {
    const doc = blank(), f = doc.Form.AddTextField(init);
    const original = appearance(f).raw;
    expect(moves(f)).toEqual([[2, 24]]);
    f.GenerateAppearance({ valign: 'bottom' });
    expect(appearance(f).raw).not.toEqual(original);
    doc.Form.GenerateAppearances();
    expect(appearance(f).raw).toEqual(original);
  });

  it('validates alignment before editing a field, regenerating a form or flattening', () => {
    const doc = blank(), f = doc.Form.AddTextField(init);
    const before = doc.Save();
    const bad = { valign: 'left' } as unknown as FieldAppearanceOptions;
    expect(() => f.GenerateAppearance(bad)).toThrow(TypeError);
    expect(() => doc.Form.GenerateAppearances(bad)).toThrow(TypeError);
    expect(() => f.Flatten(bad)).toThrow(TypeError);
    expect(() => doc.FlattenForm(bad)).toThrow(TypeError);
    expect(doc.Save()).toEqual(before);
  });
});
