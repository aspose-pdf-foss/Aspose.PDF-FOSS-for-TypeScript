import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { isArray, isDict } from '../src/types.js';
import { buildXfaPdf, POSITIONED_TEMPLATE } from './helpers/build-xfa-pdf.js';

const master = 'form1[0].#pageSet[0].P1[0].stamp[0]';
const body = 'form1[0].Page1[0].f1_01[0]';

function hybrid(value: string): Document {
  const template = POSITIONED_TEMPLATE.replace('</pageArea>',
    '<field name="stamp" x="30pt" y="12pt" w="90pt" h="15pt"><ui><textEdit/></ui>'
    + '<bind match="dataRef" ref="$record.approval"/></field></pageArea>');
  const datasets = '<datasets><data><form1><approval>' + value + '</approval></form1></data></datasets>';
  const doc = Document.Open(buildXfaPdf({ template, datasets }));
  const report = doc.ConvertXfaToAcroForm({ removeXfa: false });
  expect(report.fields.map(f => [f.name, f.page])).toEqual(expect.arrayContaining([[master, 1], [body, 1]]));
  expect(doc.Form.Get(master)?.Value).toBe(value);
  doc.Form.Get(master)!.Value = value + ' widget';
  doc.SetOutlines([{ Title: 'Reset stamp', Action: { type: 'reset', fields: [master] } }]);
  return Document.Open(doc.Save());
}

it('keeps master widgets under the composed page set with their own values, pages and bindings', () => {
  const first = hybrid('first');
  const second = hybrid('second');
  const merged = Document.Open(Document.Merge(first, second).Save());
  const masterNames = [
    'root[0].#pageSet[0].P1[0].stamp[0]',
    'root[0].#pageSet[0].P1_2[0].stamp[0]',
  ];
  expect(merged.Form.Fields.map(f => f.FullName).sort()).toEqual([
    ...masterNames, 'root[0].form1[0].Page1[0].f1_01[0]', 'root[0].form1_2[0].Page1[0].f1_01[0]',
  ].sort());
  expect(merged.GetXfaDatasetFields().map(f => [f.value, f.boundNames])).toEqual([
    ['first', [masterNames[0]]], ['second', [masterNames[1]]],
  ]);
  expect(merged.GetOutlines().map(item => item.Action)).toEqual(masterNames.map(name => ({
    type: 'reset', fields: [name],
  })));
  for (const [i, name] of masterNames.entries()) {
    const field = merged.Form.Get(name)!;
    expect(field.Value).toBe(i === 0 ? 'first widget' : 'second widget');
    const [widget] = field.Widgets;
    expect(merged.resolve(widget.get('Rect'))).toEqual([30, 765, 120, 780]);
    expect(merged.resolve(widget.get('P'))).toBe(merged.Pages[i].Dict);
    const annots = merged.resolve(merged.Pages[i].Dict.get('Annots'));
    expect(isArray(annots) && annots.some(a => merged.resolve(a) === widget)).toBe(true);
  }
  merged.Form.Get(masterNames[1])!.Value = 'updated';
  expect(Document.Open(merged.Save()).Form.Get(masterNames[0])?.Value).toBe('first widget');
  expect(second.Form.Get(master)?.Value).toBe('second widget');
});

it.each([
  [1, 'Missing[0]'], [2, '#pageSet[1]'],
] as const)('identifies an unknown AcroForm master ancestor at depth %i', (depth, unknownName) => {
  const first = hybrid('first');
  const second = hybrid('second');
  const field = second.Form.Get(master)!;
  let ancestor = field.Dict;
  for (let i = 0; i < depth; i++) {
    const parent = second.resolve(ancestor.get('Parent'));
    if (!isDict(parent)) throw new Error('missing fixture parent');
    ancestor = parent;
  }
  ancestor.set('T', { kind: 'string', bytes: Buffer.from(unknownName) });
  expect(() => Document.Merge(first, second)).toThrow(expect.objectContaining({
    message: expect.stringMatching(/^XFA merge input 2:/),
  }));
  expect(() => Document.Merge(first, second)).toThrow(unknownName);
});
