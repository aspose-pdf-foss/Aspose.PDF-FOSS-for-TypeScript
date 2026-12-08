import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { composeXfa } from '../src/xfamerge.js';
import { parseXml } from '../src/xml.js';
import { buildXfaPdf } from './helpers/build-xfa-pdf.js';

it('keeps moved page areas in their template namespace and targets the correct content area after an ID collision', () => {
  const doc = Document.Open(buildXfaPdf({
    template: '<template xmlns="urn:test"><subform name="Form" layout="tb">'
      + '<p:pageSet xmlns:p="urn:test"><p:pageArea id="paper" name="Page">'
      + '<p:contentArea id="main" name="Body" h="200pt" w="200pt"/></p:pageArea></p:pageSet>'
      + '<subform name="Section"><breakAfter targetType="contentArea" target="#main"/></subform>'
      + '</subform></template>',
  }));
  const xml = composeXfa([doc, doc], doc.loadLimits)!.packets.get('template')!;
  const root = parseXml(xml, doc.loadLimits, { qnames: true }).children[0];
  const set = root.children.find(child => child.name === 'pageSet')!;
  expect(set.children.map(area => area.attrs.get('xmlns:p'))).toEqual(['urn:test', 'urn:test']);
  const ids = set.children.map(area => area.children[0].attrs.get('id'));
  expect(new Set(ids).size).toBe(2);
  for (const [i, body] of root.children.filter(child => child.name === 'subform').entries()) {
    const section = body.children.find(child => child.name === 'subform')!;
    expect(section.children[0].attrs.get('target')).toBe('#' + ids[i]);
  }
});

it('gives unnamed body-only page areas distinguishable identities in source order', () => {
  const doc = Document.Open(buildXfaPdf({
    template: '<template><subform name="Form" layout="tb"><pageSet><occur min="1" max="1"/><pageArea>'
      + '<contentArea h="200pt" w="200pt"/></pageArea></pageSet></subform></template>',
  }));
  const merged = composeXfa([doc, doc], doc.loadLimits)!;
  const set = parseXml(merged.packets.get('template')!).children[0].children[0];
  const names = set.children.map(area => area.attrs.get('name'));
  expect(new Set(names).size).toBe(2);
  expect(merged.masterNames.map(source => source!.orderedAreas)).toEqual(names.map(name => [name]));
});
