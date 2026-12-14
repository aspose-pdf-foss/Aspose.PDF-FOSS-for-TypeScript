import { describe, it, expect } from 'vitest';
import { Document, PageFormat } from '../src/index.js';

const custom = { customScripts: true };
const js = (script: string) => ({ type: 'javascript' as const, script });

function invoice(values: Record<string, string>, scripts: Record<string, string>, order: string[] = []) {
  const doc = Document.New(PageFormat.Letter);
  const form = doc.Form;
  let y = 10;
  for (const name of new Set([...Object.keys(values), ...Object.keys(scripts)])) {
    const field = form.AddTextField({ name, page: 1, rect: [10, y, 300, y + 24], value: values[name] ?? '' });
    if (scripts[name]) field.SetActions({ calculate: js(scripts[name]) });
    y += 30;
  }
  form.Dict!.set('CO', order.map(n => form.Get(n)!.Dict));
  return doc;
}

describe('opt-in AcroForm calculations', () => {
  it('takes only the chosen branch and preserves the default report and calculation order', () => {
    const script = "var q = this.getField('qty').value; var p = getField('price').value;\n"
      + 'if (q > 10) { event.value = q * p * 0.9; } else { event.value = q * p; }';
    const doc = invoice({ qty: '12', price: '10', total: 'old' }, { total: script }, ['total']);
    expect(doc.Form.Recalculate()).toEqual({ changed: [], notInOrder: [],
      unrecognised: [{ field: 'total', trigger: 'calculate', script }] });
    expect(doc.Form.Recalculate(custom).changed).toEqual([{ field: 'total', from: 'old', to: '108' }]);
    doc.Form.Get('qty')!.Value = '5';
    expect(doc.Form.Recalculate(custom).changed[0].to).toBe('50');
    expect(doc.Form.Recalculate(custom).changed).toEqual([]);
  });

  it('uses valueAsString for currency text and finite numeric conversion for arithmetic', () => {
    const doc = invoice({ fee: '$1,000', adj: '200', rate: '5%' }, {
      total: 'var a = Number(this.getField("fee").valueAsString.replace("$","").replace(",",""));\r'
        + 'var b = Number(getField("adj").value); var r = Number(getField("rate").valueAsString.replace("%",""));\r'
        + 'event.value = (a+b) + ((a+b) * (r * .01))',
    });
    expect(doc.Form.Recalculate(custom).changed[0].to).toBe('1260');
  });

  it('loads named helper declarations after reopen and follows reads through an indexed loop', () => {
    const doc = invoice({ a: '1.5', b: '2.25' }, { total: "event.value = sumOf(['a', 'b']);" });
    doc.SetJavaScript('math', 'function sumOf(names) { var s = 0; for (var i = 0; i < names.length; i++) '
      + 's += AFMakeNumber(getField(names[i]).value) || 0; return s; }');
    const reopened = Document.Open(doc.Save());
    expect(reopened.Form.Recalculate(custom).changed).toEqual([{ field: 'total', from: '', to: '3.75' }]);
  });

  it('orders mixed native and custom dependencies once even with reversed or missing CO entries', () => {
    const doc = invoice({ a: '2', mid: '8' }, {
      out: 'event.value = getField("mid").value + 1',
      mid: 'AFSimple_Calculate("SUM", ["part"])',
      part: 'event.value = this.getField("a").value * 2',
    }, ['out', 'mid']);
    const report = doc.Form.Recalculate(custom);
    expect(report.notInOrder).toEqual(['part']);
    expect(report.changed.map(c => [c.field, c.to])).toEqual([['part', '4'], ['mid', '4'], ['out', '5']]);
    expect(Document.Open(doc.Save()).Form.Get('out')!.Value).toBe('5');
  });

  it('lets separate fields use the same helper during a dependency read', () => {
    const doc = invoice({ price: '8' }, {
      total: "event.value = twice('sub')",
      sub: "event.value = twice('price')",
    });
    doc.SetJavaScript('math', 'function twice(n) { return getField(n).value * 2; }');
    expect(doc.Form.Recalculate(custom).changed.map(c => c.to)).toEqual(['16', '32']);
  });

  it('reports an unsupported input and refuses to publish a total from its stale value', () => {
    const doc = invoice({ total: '9', input: '5' }, {
      total: 'event.value = getField("input").value + 1',
      input: 'while (true) {}',
    });
    const report = doc.Form.Recalculate(custom);
    expect(report.changed).toEqual([]);
    expect(report.unrecognised.map(x => x.reason)).toEqual(['unsupported', 'dependency']);
  });

  it('handles local assignments, operator precedence, comments and short-circuit conditions', () => {
    const doc = invoice({ a: '3' }, {
      b: "var v = +getField('a').valueAsString; // input\r v += 2 * 4; v -= 1;"
        + "if (!(v < 10) && (v === 10 || getField('missing').value)) event.value = (v / 4).toFixed(2);",
    });
    expect(doc.Form.Recalculate(custom).changed[0].to).toBe('2.50');
  });

  it('keeps cyclic and dependent totals intact while refreshing independent values', () => {
    const doc = invoice({ total: 'old', a: '1', b: '2' }, {
      total: 'event.value = getField("a").value + 10',
      a: 'event.value = getField("b").value + 1',
      b: 'AFSimple_Calculate("SUM", "a")',
      ok: 'event.value = true ? 7 : getField("ok").value',
    });
    const report = doc.Form.Recalculate(custom);
    expect(report.changed.map(c => c.field)).toEqual(['ok']);
    expect(report.unrecognised.map(x => x.field).sort()).toEqual(['a', 'b', 'total']);
    expect(report.unrecognised.filter(x => x.reason === 'cycle').map(x => x.field).sort()).toEqual(['a', 'b']);
    expect(report.unrecognised.find(x => x.field === 'total')?.reason).toBe('dependency');
    expect(doc.Form.Get('total')!.Value).toBe('old');
    expect(doc.Form.Get('a')!.Value).toBe('1');
    expect(doc.Form.Get('b')!.Value).toBe('2');
  });

  it.each(['process.env.PATH', 'globalThis', 'Date.now()', 'Math.random()', 'event.constructor',
    'this.getField("a").constructor', 'this["getField"]("a").value', 'unknown()', '1/0',
  ])('refuses %s without committing a partial assignment', expression => {
    const script = 'event.value = 42; event.value = ' + expression;
    const doc = invoice({ a: 'kept' }, { a: script }, ['a']);
    expect(doc.Form.Recalculate(custom).unrecognised).toEqual([
      { field: 'a', trigger: 'calculate', script, reason: 'unsupported' },
    ]);
    expect(doc.Form.Get('a')!.Value).toBe('kept');
  });

  it('does not install part of a document script containing top-level statements', () => {
    const doc = invoice({ a: 'kept' }, { a: 'event.value = discount(10)' });
    doc.SetJavaScript('bad', 'function discount(x) { return x/2; } app.alert("hello");');
    expect(doc.Form.Recalculate(custom).unrecognised[0].reason).toBe('unsupported');
    expect(doc.Form.Get('a')!.Value).toBe('kept');
  });

  it('limits syntax, function recursion and repeated string growth without a host stack failure', () => {
    const doc = invoice({ a: 'kept' }, { a: 'event.value = ' + '('.repeat(5000) + '1' + ')'.repeat(5000) });
    expect(doc.Form.Recalculate(custom).unrecognised[0].reason).toBe('depth-limit');
    doc.SetJavaScript('f', 'function f(x) { return f(x+1); }');
    doc.Form.Get('a')!.SetActions({ calculate: js('event.value = f(0)') });
    expect(doc.Form.Recalculate(custom).unrecognised[0].reason).toBe('cycle');
    doc.Form.Get('a')!.SetActions({ calculate: js('var x="abc";' + 'x+=x;'.repeat(40) + 'event.value=x;') });
    expect(doc.Form.Recalculate(custom).unrecognised[0].reason).toBe('work-limit');
    expect(doc.Form.Get('a')!.Value).toBe('kept');
  });

  it('bounds total work across fields and depth across field reads', () => {
    const doc = invoice({}, { a: 'event.value=1', b: 'event.value=2', c: 'event.value=3' });
    const report = doc.Form.Recalculate({ ...custom, maxOperations: 30 });
    expect(report.changed.map(c => c.field)).toEqual(['a']);
    expect(report.unrecognised.at(-1)?.reason).toBe('work-limit');
    const chain = invoice({}, { a: 'event.value=getField("b").value', b: 'event.value=getField("c").value', c: 'event.value=4' });
    expect(chain.Form.Recalculate({ ...custom, maxDepth: 3 }).unrecognised.some(x => x.reason === 'depth-limit')).toBe(true);
    expect(() => doc.Form.Recalculate({ customScripts: 1 as never })).toThrow(TypeError);
    expect(() => doc.Form.Recalculate({ ...custom, maxDepth: Infinity })).toThrow(RangeError);
  });
});

describe('opt-in AcroForm display values', () => {
  it('formats without changing V and uses the same helpers when flattening', () => {
    const doc = invoice({ weight: '1234.567' }, {});
    doc.SetJavaScript('units', "function kg(x) { return util.printf('%,0.2f kg', x); }");
    const field = doc.Form.Get('weight')!;
    field.SetActions({ format: js('event.value = kg(event.value);') });
    expect(field.FormattedValue).toBeUndefined();
    expect(field.GetFormattedValue(custom)).toBe('1,234.57 kg');
    expect(field.Value).toBe('1234.567');
    doc.FlattenForm({ format: true, ...custom });
    expect(doc.Pages[0].GetText()).toContain('1,234.57 kg');
  });

  it('branches on the raw value, rejects unsupported formats and leaves native formats available', () => {
    const doc = invoice({ label: 'abc' }, {});
    const field = doc.Form.Get('label')!;
    field.SetActions({ format: js("if (event.value == '') event.value = 'n/a'; else event.value = event.value.toUpperCase();") });
    expect(field.GetFormattedValue(custom)).toBe('ABC');
    field.Value = '';
    expect(field.GetFormattedValue(custom)).toBe('n/a');
    field.SetActions({ format: js('event.value = process.cwd()') });
    expect(field.GetFormattedValue(custom)).toBeUndefined();
    field.Value = '1234.5';
    field.SetActions({ format: js('AFNumber_Format(2, 0, 0, 0, "$", true);') });
    expect(field.GetFormattedValue(custom)).toBe('$1,234.50');
  });

  it('shares the formatter budget across widgets, falling back to each raw value', () => {
    const doc = invoice({ first: 'alpha', second: 'bravo' }, {});
    for (const field of doc.Form.Fields)
      field.SetActions({ format: js('event.value=event.value.toUpperCase()') });
    doc.FlattenForm({ format: true, ...custom, maxOperations: 80 });
    const text = doc.Pages[0].GetText();
    expect(text).toContain('ALPHA');
    expect(text).toContain('bravo');
  });
});
