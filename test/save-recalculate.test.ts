import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Document, PageFormat, UnsupportedFeatureError, type RecalculateReport, type SaveOptions } from '../src/index.js';
import { mergePdfFiles } from '../src/node.js';
import { buildSigner } from './helpers/build-signer.js';
import type { PdfObject } from '../src/types.js';

const sum = (names: string) => 'AFSimple_Calculate("SUM", "' + names + '")';
function invoice(scripts: Record<string, string> = { total: sum('qty, price') }, order = Object.keys(scripts)) {
  const doc = Document.New(PageFormat.Letter);
  const form = doc.Form;
  const refs = new Map<string, PdfObject>();
  const entries = [['qty', '7'], ['price', '5'], ...Object.keys(scripts).map(n => [n, '1'])];
  for (const [i, [name, value]] of entries.entries()) {
    const y = 40 * i + 10;
    const field = form.AddTextField({ name, value, page: 1, rect: [10, y, 210, y + 24] });
    if (scripts[name]) field.SetActions({ calculate: { type: 'javascript', script: scripts[name] } });
    refs.set(name, (form.Dict!.get('Fields') as PdfObject[]).at(-1)!);
  }
  form.Dict!.set('CO', order.map(n => refs.get(n)!));
  return doc;
}

const total = (doc: Document) => doc.Form.Get('total')!.Value;

describe('save-time calculation', () => {
  it('keeps disabled bytes and values unchanged, then updates the live and saved appearance on demand', () => {
    const doc = invoice();
    const before = doc.Save();
    expect(doc.Save({ recalculate: false })).toEqual(before);
    expect(total(doc)).toBe('1');
    const out = Document.Open(doc.Save({ recalculate: true }));
    expect(total(doc)).toBe('12');
    expect(total(out)).toBe('12');
    expect(out.Pages[0].SearchAnnotations('12')).toHaveLength(1);
    doc.Form.Get('qty')!.Value = '20';
    expect(total(Document.Open(doc.Save()))).toBe('12');
    expect(total(Document.Open(doc.Save({ recalculate: true })))).toBe('25');
  });

  it('runs duplicate and cyclic /CO entries once in explicit order and reports unlisted and unsupported calculations', () => {
    const script = 'event.value = 90;';
    const doc = invoice({ a: sum('b, qty'), b: sum('a, price'), left: sum('qty'), opaque: script },
      ['b', 'a', 'b', 'opaque']);
    const reports: RecalculateReport[] = [];
    const out = Document.Open(doc.Save({ compressed: true, recalculate: { onReport: r => reports.push(r) } }));
    expect(reports).toHaveLength(1);
    expect(reports[0].changed).toEqual([
      { field: 'b', from: '1', to: '6' }, { field: 'a', from: '1', to: '13' },
    ]);
    expect(reports[0].notInOrder).toEqual(['left']);
    expect(reports[0].unrecognised).toMatchObject([{ field: 'opaque', script }]);
    expect(['a', 'b', 'left', 'opaque'].map(n => out.Form.Get(n)!.Value)).toEqual(['13', '6', '1', '1']);
  });

  it('bounds custom dependency cycles and invalid input without losing independent changes', async () => {
    const doc = invoice({ a: 'event.value = getField("b").value + 1;', b: sum('a'),
      invalid: 'event.value = 1 / 0;', total: sum('qty, price') }, ['a', 'invalid']);
    const reports: RecalculateReport[] = [];
    const out = Document.Open(await doc.SaveAsync({ recalculate: { customScripts: true, onReport: r => reports.push(r) } }));
    expect(reports).toHaveLength(1);
    expect(reports[0].unrecognised.filter(x => x.reason === 'cycle').map(x => x.field).sort()).toEqual(['a', 'b']);
    expect(reports[0].unrecognised.some(x => x.field === 'invalid')).toBe(true);
    for (const n of ['a', 'b', 'invalid']) expect(out.Form.Get(n)!.Value).toBe('1');
    expect(total(out)).toBe('12');
  });

  it.each([false, true])('enforces work limits with customScripts=%s', customScripts => {
    const doc = invoice(), reports: RecalculateReport[] = [];
    const out = Document.Open(doc.Save({ recalculate: { customScripts, maxOperations: 2, onReport: r => reports.push(r) } }));
    expect(reports[0]?.unrecognised).toMatchObject([{ field: 'total', reason: 'work-limit' }]);
    expect(total(out)).toBe('1');
  });

  it('calculates before barcode refresh on incremental Save and SaveAsync', async () => {
    const doc = invoice();
    doc.Form.AddBarcodeField({ name: 'code', rect: [10, 200, 320, 320], page: 1, fields: ['total'] });
    const base = doc.Save();
    for (const async of [false, true]) {
      const current = Document.Open(base);
      const opts = { incremental: true, recalculate: true };
      const bytes = async ? await current.SaveAsync(opts) : current.Save(opts);
      expect(bytes.subarray(0, base.length)).toEqual(base);
      const out = Document.Open(bytes);
      expect(total(out)).toBe('12');
      expect(out.Form.Get('code')!.Value).toBe('12');
      expect(out.Form.RefreshBarcodes().updated).toEqual([]);
    }
  });

  it('validates calculation settings and append requirements before any edits', () => {
    const doc = invoice(), before = doc.Save();
    for (const bad of [null, 1, [], 'always', { customScripts: 1 }, { onReport: true }]) {
      expect(() => doc.Save({ recalculate: bad } as SaveOptions)).toThrow(TypeError);
    }
    for (const bad of [{ maxDepth: 65 }, { maxOperations: 0 }]) {
      expect(() => doc.Save({ recalculate: bad })).toThrow(RangeError);
    }
    expect(() => doc.Save({ incremental: true, recalculate: true })).toThrow(UnsupportedFeatureError);
    expect(doc.Save()).toEqual(before);
  });

  it('refuses incompatible linearization options before changing calculated fields', () => {
    const doc = invoice();
    expect(() => doc.Save({ linearized: true, encrypt: { userPassword: 'pw' }, recalculate: true }))
      .toThrow(UnsupportedFeatureError);
    expect(total(doc)).toBe('1');
    expect(() => doc.Save({ linearized: true, streamFilter: 'ASCIIHexDecode', recalculate: true }))
      .toThrow(UnsupportedFeatureError);
    expect(total(doc)).toBe('1');
  });

  it('lets a synchronous report handler stop publication while keeping successful edits', () => {
    const dir = mkdtempSync(join(tmpdir(), 'form-report-'));
    try {
      const file = join(dir, 'result.pdf');
      writeFileSync(file, 'previous');
      const doc = invoice({ total: sum('qty, price'), invalid: 'event.value = 1 / 0;' });
      expect(() => doc.WriteTo(file, { recalculate: { onReport(report) {
        if (report.unrecognised.length) throw new Error('Review calculations');
      } } })).toThrow('Review calculations');
      expect(readFileSync(file, 'utf8')).toBe('previous');
      expect(total(doc)).toBe('12');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  it('leaves sealed and reopened signed revisions untouched even when a rewrite is requested', async () => {
    const doc = invoice();
    await doc.Sign(buildSigner({ type: 'ec' }));
    const signed = doc.Save();
    const reopened = Document.Open(signed);
    for (const current of [doc, reopened]) {
      expect(() => current.Save({ recalculate: true })).toThrow(UnsupportedFeatureError);
      await expect(current.SaveAsync({ incremental: false, recalculate: true })).rejects.toThrow(UnsupportedFeatureError);
      expect(total(current)).toBe('1');
      expect(current.Save({ recalculate: false })).toEqual(signed);
    }
  });

  it('honors signatures reachable only through catalog permissions', () => {
    for (const key of ['DocMDP', 'UR', 'UR3']) {
      const doc = invoice();
      const signature = new Map<string, PdfObject>([['ByteRange', [0, 100, 120, 25]]]);
      doc.catalog().set('Perms', new Map([[key, signature]]));
      const current = Document.Open(doc.Save());
      expect(() => current.Save({ recalculate: true })).toThrow(UnsupportedFeatureError);
      expect(total(current)).toBe('1');
    }
  });

  it('reports depth limits in dependency mode and applies standard numeric coercion in ordinary mode', () => {
    const doc = invoice({ total: sum('extra, price'), extra: sum('qty') });
    const reports: RecalculateReport[] = [];
    doc.Save({ recalculate: { customScripts: true, maxDepth: 1, onReport: r => reports.push(r) } });
    expect(reports[0].unrecognised).toMatchObject([
      { field: 'extra', reason: 'depth-limit' }, { field: 'total', reason: 'dependency' },
    ]);
    expect(total(doc)).toBe('1');
    doc.Form.Get('price')!.Value = 'unknown';
    doc.Form.Get('extra')!.Value = '3';
    expect(total(Document.Open(doc.Save({ recalculate: true })))).toBe('3');
    expect(doc.Form.Get('extra')!.Value).toBe('7');
  });

  it('refuses AppendOnly and encrypted inputs without calling the report handler or changing values', () => {
    const doc = invoice();
    const encrypted = Document.Open(doc.Save({ encrypt: { userPassword: 'pw', algorithm: 'rc4' } }), { password: 'pw' });
    doc.Form.Dict!.set('SigFlags', 2);
    const reopened = Document.Open(doc.Save());
    const reports: RecalculateReport[] = [];
    for (const current of [doc, reopened, encrypted]) {
      expect(() => current.Save({ incremental: false, recalculate: { onReport: r => reports.push(r) } }))
        .toThrow(UnsupportedFeatureError);
      expect(total(current)).toBe('1');
    }
    expect(reports).toHaveLength(0);
  });

  it('runs once for classic and compressed WriteTo and for the merged output of mergePdfFiles', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'form-save-'));
    try {
      const input = join(dir, 'input.pdf'), output = join(dir, 'result.pdf');
      const reports: RecalculateReport[] = [];
      const recalculate = { onReport: (r: RecalculateReport) => reports.push(r) };
      for (const compressed of [false, true]) {
        invoice().WriteTo(output, { recalculate, compressed });
        expect(total(Document.Open(readFileSync(output)))).toBe('12');
      }
      writeFileSync(input, invoice().Save());
      await mergePdfFiles([input], output, { recalculate });
      expect(total(Document.Open(readFileSync(output)))).toBe('12');
      expect(reports).toHaveLength(3);
      expect(total(Document.Open(readFileSync(input)))).toBe('1');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
