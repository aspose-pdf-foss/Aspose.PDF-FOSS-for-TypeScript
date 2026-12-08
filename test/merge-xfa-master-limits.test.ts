import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { LoadLimits } from '../src/loadlimits.js';
import { buildXfaPlan } from '../src/xfaconvert.js';
import { buildXfaPdf, POSITIONED_TEMPLATE } from './helpers/build-xfa-pdf.js';

function boilerplate(count: number, fields: number, limit: number) {
  const stamps = Array.from({ length: fields }, (_, i) =>
    '<field name="stamp' + i + '" w="12pt" h="12pt"><ui><textEdit/></ui></field>');
  const template = POSITIONED_TEMPLATE.replace('<pageSet>', '<pageSet><pageArea name="Cover">'
    + '<occur max="' + count + '"/><medium short="8.5in" long="11in"/>' + stamps.join('') + '</pageArea>');
  return Document.Open(buildXfaPdf({ template, needsRendering: true }),
    { limits: LoadLimits.defaults.with({ maxContainerItems: limit }) });
}

const inspect = (doc: Document) => buildXfaPlan(doc, {}, () => {});
const limited = expect.objectContaining({ name: 'ResourceLimitError', limit: 'maxContainerItems' });

it('charges boilerplate pages as they open even when they have no fields', () => {
  expect(inspect(boilerplate(40, 0, 100)).newPages).toHaveLength(41);
  expect(() => inspect(boilerplate(110, 0, 100))).toThrow(limited);
});

it('charges the fields repeated on each actual master page', () => {
  expect(inspect(boilerplate(40, 0, 150)).newPages).toHaveLength(41);
  expect(inspect(boilerplate(40, 4, 300)).entries.filter(e => e.master)).toHaveLength(160);
  expect(() => inspect(boilerplate(40, 4, 150))).toThrow(limited);
});

it('applies the output resource policy to the combined expanded template', () => {
  const template = POSITIONED_TEMPLATE.replace('<subform name="Page1" layout="position">',
    '<subform name="Page1" layout="position"><occur min="24" initial="24" max="24"/>');
  const input = Document.Open(buildXfaPdf({ template, needsRendering: true }));
  expect(() => Document.mergeFileInputs([input, input], LoadLimits.defaults.with({ maxContainerItems: 180 }), false))
    .toThrow(limited);
});
