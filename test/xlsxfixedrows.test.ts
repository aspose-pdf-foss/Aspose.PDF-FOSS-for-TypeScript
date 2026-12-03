import { expect, it } from 'vitest';
import { Document, PageFormat } from '../src/index.js';
import { writeZip } from '../src/zip.js';
import { openZip } from '../src/zipread.js';
import { buildXlsxImport } from './helpers/build-xlsx-import.js';
import { decodePng } from './helpers/decode-png.js';

function salesPage(wrap: boolean) {
  const zip = openZip(buildXlsxImport());
  const entries = zip.entries.map(({ path }) => {
    let bytes = zip.read(path);
    if (path === 'xl/worksheets/sheet3.xml' || path === 'xl/styles.xml') {
      let xml = new TextDecoder().decode(bytes);
      if (path.endsWith('sheet3.xml')) xml = xml.replace('>Left<', '>One two three four five six seven eight<')
        .replace('ht="20"', 'ht="34"');
      else if (wrap) xml = xml.replace('<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
        '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment wrapText="1"/></xf>');
      bytes = new TextEncoder().encode(xml);
    }
    return { path, bytes };
  });
  const doc = Document.New();
  doc.AddXlsx(writeZip(entries), { format: PageFormat.custom(240, 180), margin: 10 });
  return Document.Open(doc.Save()).Pages[0];
}

it.each([false, true])('keeps fixed row geometry and clips text within the cell (wrap=%s)', wrap => {
  const page = salesPage(wrap);
  // B4 begins 26 + 34 + 32 points down the sheet; its picture starts 5 points lower.
  const [image] = page.GetImagePlacements();
  expect(image.bounds[3]).toBeCloseTo(180 - 10 - 92 - 5);
  const pixels = decodePng(page.ToImage({ scale: 1 }));
  let inkBands = 0, priorInk = false;
  for (let y = 36; y < 70; y++) {
    let ink = false;
    for (let x = 10; x < 62; x++) if (pixels.at(x, y)[0] < 128) ink = true;
    if (ink && !priorInk) inkBands++;
    priorInk = ink;
    // Inside B2, beyond its own short "Right" label.
    for (let x = 105; x < 155; x++) expect(pixels.at(x, y)[0]).toBe(255);
  }
  if (wrap) expect(inkBands).toBeGreaterThan(1);
  else expect(inkBands).toBe(1);
});
