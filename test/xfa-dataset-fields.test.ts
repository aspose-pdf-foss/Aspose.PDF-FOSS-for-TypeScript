import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Document, LoadLimits, PdfParseError, ResourceLimitError } from '../src/index.js';
import { buildXfaPdf } from './helpers/build-xfa-pdf.js';

const datasets = '<xfa:datasets xmlns:xfa="http://www.xfa.org/schema/xfa-data/1.0/"><xfa:data>' +
  '<order><row><part>R&amp;D</part></row><unused/><row><part>R&amp;D</part></row>' +
  '<tags><value>blue</value><value>緑</value></tags><empty xfa:dataNode="dataGroup"/></order>' +
  '</xfa:data></xfa:datasets>';
const template = '<template><subform name="order" layout="tb"><subform name="row">' +
  '<occur min="0" max="-1"/><field name="part"><ui><textEdit/></ui></field></subform>' +
  '<field name="alias"><bind match="dataRef" ref="$record.row[1].part"/><ui><textEdit/></ui></field>' +
  '<field name="unused"><bind match="none"/><ui><textEdit/></ui></field></subform></template>';

describe('Document.GetXfaDatasetFields', () => {
  it('finds the Adobe W-9 field through its unbound page subform', () => {
    const doc = Document.Open(readFileSync(new URL('./fixtures/xfa/irs-fw9.pdf', import.meta.url)));
    const name = 'topmostSubform[0].Page1[0].f1_01[0]';
    expect(doc.Form.Get(name)?.FullName).toBe(name);
    expect(doc.GetXfaDatasetFields().find(f => f.dataPath === 'topmostSubform[0].f1_01[0]'))
      .toEqual({ dataPath: 'topmostSubform[0].f1_01[0]', value: '', boundNames: [name] });
  });

  it('joins DD 3183’s first title datum to Adobe’s field after the title draw', () => {
    const doc = Document.Open(readFileSync(new URL('./fixtures/xfa/dod-dd3183.pdf', import.meta.url)));
    const name = 'form1[0].#subform[0].title[1]';
    expect(doc.Form.Get(name)?.FullName).toBe(name);
    expect(doc.GetXfaDatasetFields().find(f => f.dataPath === 'form1[0].title[0]')?.boundNames)
      .toEqual([name]);
  });

  it.each([true, false])('keeps indexed data and template bindings across reopen (single stream %s)', singleStream => {
    const doc = Document.Open(buildXfaPdf({ datasets, template, singleStream, needsRendering: true }));
    const before = doc.Save();
    const fields = [
      { dataPath: 'order[0].row[0].part[0]', value: 'R&D', boundNames: ['order[0].row[0].part[0]'] },
      { dataPath: 'order[0].unused[0]', value: '', boundNames: [] },
      { dataPath: 'order[0].row[1].part[0]', value: 'R&D', boundNames: ['order[0].row[1].part[0]', 'order[0].alias[0]'] },
      { dataPath: 'order[0].tags[0]', value: ['blue', '緑'], boundNames: [] },
    ];
    expect(doc.GetXfaDatasetFields()).toEqual(fields);
    const after = doc.Save();
    expect(after).toEqual(before);
    expect(Document.Open(after).GetXfaDatasetFields()).toEqual(fields);
  });

  it('reads stored values from a datasets-only form', () => {
    const doc = Document.Open(buildXfaPdf({ template: '', datasets: '<datasets><data><ID>001</ID></data></datasets>' }));
    expect(doc.GetXfaDatasetFields()).toEqual([{ dataPath: 'ID[0]', value: '001', boundNames: [] }]);
  });

  it('returns an empty list for a PDF without datasets or a template without saved values', () => {
    expect(Document.New().GetXfaDatasetFields()).toEqual([]);
    expect(Document.Open(buildXfaPdf({ template })).GetXfaDatasetFields()).toEqual([]);
  });

  it('reports an unreadable datasets packet', () => {
    const doc = Document.Open(buildXfaPdf({ template, datasets: '<datasets><data></datasets>' }));
    expect(() => doc.GetXfaDatasetFields()).toThrow(PdfParseError);
  });

  it('rejects a second XML root in a datasets packet', () => {
    const doc = Document.Open(buildXfaPdf({ template, datasets: datasets + '<other/>' }));
    expect(() => doc.GetXfaDatasetFields()).toThrow(PdfParseError);
  });

  it('honors the document XML nesting limit', () => {
    const xml = '<datasets><data>' + '<g>'.repeat(14) + 'value' + '</g>'.repeat(14) + '</data></datasets>';
    const doc = Document.Open(buildXfaPdf({ template: '', datasets: xml }), {
      limits: LoadLimits.defaults.with({ maxNestingDepth: 10 }),
    });
    expect(() => doc.GetXfaDatasetFields()).toThrow(ResourceLimitError);
  });
});
