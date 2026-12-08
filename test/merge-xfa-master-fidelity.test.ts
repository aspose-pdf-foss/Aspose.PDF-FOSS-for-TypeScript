import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { UnsupportedFeatureError } from '../src/errors.js';
import { buildXfaPdf } from './helpers/build-xfa-pdf.js';

function openDynamic(masterOnly: boolean): Document {
  const field = (name: string) => `<field name="${name}" x="1pt" y="1pt" w="25pt" h="12pt"><ui><textEdit/></ui></field>`;
  const template = `<template><subform name="form1" layout="tb">
    <pageSet><pageArea name="Sheet"><medium short="240pt" long="360pt"/>
      <contentArea w="200pt" h="300pt"/>${field('header')}</pageArea></pageSet>
    <subform name="Page1" layout="position" w="100pt" h="40pt">${masterOnly ? '' : field('body')}</subform>
  </subform></template>`;
  return Document.Open(buildXfaPdf({ template, needsRendering: true }));
}

it('refuses a dynamic source whose master widgets disappear when it converts alone', () => {
  const standalone = openDynamic(true);
  const report = standalone.ConvertXfaToAcroForm();
  expect(report.pagesCreated).toBe(0);
  expect(report.skipped).toContainEqual(expect.objectContaining({ reason: expect.stringMatching(/placeholder/) }));
  expect(standalone.Pages[0].MediaBox).toEqual([0, 0, 612, 792]);
  expect(standalone.Form.Fields).toHaveLength(0);

  const merge = () => Document.Merge(openDynamic(false), openDynamic(true));
  expect(merge).toThrow(UnsupportedFeatureError);
  expect(merge).toThrow(/input 2.*(?:placeholder|body)/i);
});
