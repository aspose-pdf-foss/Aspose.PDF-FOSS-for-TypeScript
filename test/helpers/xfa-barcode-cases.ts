import { Document } from '../../src/index.js';
import { buildXfaPdf } from './build-xfa-pdf.js';

export const linearCases = [
  ['code128', 'Lot-123456', 'CODE_128', 'Lot-123456'],
  ['code128A', 'ABC123', 'CODE_128', 'ABC123'],
  ['code128B', 'ab123456', 'CODE_128', 'ab123456'],
  ['code128C', '00123456', 'CODE_128', '00123456'],
  ['code3Of9', 'Batch-19', 'CODE_39', 'BATCH-19'],
  ['ean13', '590123412345', 'EAN_13', '5901234123457'],
  ['ean8', '9638507', 'EAN_8', '96385074'],
  ['upcA', '03600029145', 'UPC_A', '036000291452'],
] as const;

export function barcodeForm(body: string, data = '', master = '', extra?: Record<string, string>) {
  const template = `<template><subform name="Form" layout="tb">
    <pageSet><pageArea name="Page"><medium short="360pt" long="540pt"/>
      <contentArea x="24pt" y="24pt" w="312pt" h="492pt"/>${master}</pageArea></pageSet>
    ${body}</subform></template>`;
  return Document.Open(buildXfaPdf({ template, needsRendering: true, extra,
    datasets: `<datasets><data><Form>${data}</Form></data></datasets>` }));
}

export function sampleForm() {
  const body = linearCases.map(([type]) => `<field name="${type}" w="300pt" h="60pt">
    <ui><barcode type="${type}" moduleWidth="2pt" textLocation="none"/></ui>
    <value><text>WRONG</text></value></field>`).join('');
  return barcodeForm(body, linearCases.map(([type, value]) => `<${type}>${value}</${type}>`).join(''));
}

/** Threshold a complete scanline through each field, retaining both margins.
 * No module boundaries or widths are supplied to the reader. */
export function scanlines(page: { ToPixels(options: { scale: number }): { width: number; data: ArrayLike<number> } }) {
  const { width, data } = page.ToPixels({ scale: 2 });
  return linearCases.map(([type, , format, expected], index) => {
    const y = 2 * (24 + 60 * index + 30);
    let bits = '';
    for (let x = 0; x < width; ++x) bits += data[(y * width + x) * 4] < 128 ? '1' : '0';
    return { type, format, expected, bits };
  });
}
