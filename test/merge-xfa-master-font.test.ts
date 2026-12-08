import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { replaceTable } from '../src/sfntwrite.js';
import { isDict, isName, isStream } from '../src/types.js';
import { buildHoleTtf, buildInkTtf, buildNameRecords } from './helpers/build-sfnt.js';
import { buildXfaPdf, POSITIONED_TEMPLATE } from './helpers/build-xfa-pdf.js';

function openWithLabel(program: Uint8Array): Document {
  const label = '<draw x="10pt" y="12pt" w="60pt" h="22pt"><font typeface="Label" size="16pt"/>'
    + '<value><text>A</text></value></draw>';
  const template = POSITIONED_TEMPLATE.replace('</pageArea>', label + '</pageArea>');
  const doc = Document.Open(buildXfaPdf({ template, needsRendering: true }));
  const names = buildNameRecords([
    { plat: 3, nameID: 1, text: 'Label' }, { plat: 3, nameID: 2, text: 'Regular' },
    { plat: 3, nameID: 6, text: 'Label' },
  ]);
  const fullFont = replaceTable(program, 'name', names);
  const font = doc.AddFont(fullFont);
  doc.Pages[0].AddText('A', 1, 1, { font });
  const saved = Document.Open(doc.Save());
  // Authoring embeds a display subset. XFA resolves the family's own name
  // table, so put the complete program in the same reachable descriptor.
  for (const [, object] of saved.objectEntries()) {
    if (!isDict(object)) continue;
    const type = object.get('Type');
    if (!isName(type) || type.name !== 'FontDescriptor') continue;
    const stream = saved.resolve(object.get('FontFile2'));
    if (!isStream(stream)) continue;
    object.set('FontFile2', saved.allocObject({
      kind: 'stream', raw: fullFont, dict: new Map([['Length1', fullFont.length]]),
    }));
    return saved;
  }
  throw new Error('Missing fixture font descriptor');
}

it('detects master labels whose identical requested font would paint a different glyph', () => {
  // Both faces advance A by one em. One glyph is solid and the other has a hole.
  const solid = openWithLabel(buildInkTtf());
  const hollow = openWithLabel(buildHoleTtf());
  for (const source of [solid, hollow]) {
    const independent = Document.Open(source.Save());
    const report = independent.ConvertXfaToAcroForm();
    expect(report.skipped).toEqual([]);
    expect(report.chromePages).toBe(1);
    expect(Document.Open(independent.Save()).Pages[0].GetText()).toContain('A');
  }
  expect(() => Document.Merge(solid, hollow)).toThrow(/input 2.*(?:font|paint)/i);
});
