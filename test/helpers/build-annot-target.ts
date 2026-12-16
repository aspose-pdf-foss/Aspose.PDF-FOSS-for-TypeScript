const enc = (s: string) => new TextEncoder().encode(s);
const byteLen = (s: string) => enc(s).length;

/** Assemble a classic-xref PDF from a 1-based array of object bodies. */
function assemble(objects: string[], maxObj: number, rootNum: number): Uint8Array {
  let body = '%PDF-1.7\n%\xE2\xE3\xCF\xD3\n';
  const offsets: number[] = new Array(maxObj + 1).fill(0);
  for (let n = 1; n <= maxObj; n++) {
    offsets[n] = byteLen(body);
    body += `${n} 0 obj\n${objects[n]}\nendobj\n`;
  }
  const xrefOffset = byteLen(body);
  let xref = `xref\n0 ${maxObj + 1}\n0000000000 65535 f \n`;
  for (let n = 1; n <= maxObj; n++) xref += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`;
  const trailer = `trailer\n<< /Size ${maxObj + 1} /Root ${rootNum} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return enc(body + xref + trailer);
}

/** Imported media with indirect settings, a nested name tree and a non-first
 *  active configuration. Objects 14 and 15 have different display and tree names. */
export function buildMediaTarget(): Uint8Array {
  const objects: string[] = [];
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = '<< /Type /Pages /Count 1 /Kids [3 0 R] /MediaBox [0 0 300 200] >>';
  objects[3] = '<< /Type /Page /Parent 2 0 R /Annots [4 0 R 6 0 R 8 0 R 10 0 R] >>';
  objects[4] = '<< /Subtype /Sound /Rect [1 1 11 11] /Sound 5 0 R /Private 21 >>';
  objects[5] = '<< /R 22050 /Vendor 22 /Filter /ASCIIHexDecode /Length 7 >>\nstream\n00ff80>\nendstream';
  objects[6] = '<< /Subtype /Movie /Rect [1 1 11 11] /Movie 7 0 R /A << /Mode /Repeat >> >>';
  objects[7] = '<< /F (../clip.mov) /Rotate 90 /Poster true /Vendor 23 >>';
  objects[8] = '<< /Subtype /Screen /Rect [1 1 11 11] /A 9 0 R >>';
  objects[9] = '<< /S /Rendition /OP 4 /AN 8 0 R /R << /S /MR /N (Short) /Vendor 24 /C << /S /MCD /CT (audio/aac) /D 15 0 R >> >> >>';
  objects[10] = '<< /Subtype /RichMedia /Rect [1 1 11 11] /RichMediaSettings 11 0 R /RichMediaContent 12 0 R >>';
  objects[11] = '<< /Activation 18 0 R /Deactivation << /Condition /PI >> /Vendor 25 >>';
  objects[12] = '<< /Assets << /Kids [13 0 R] >> /Configurations [<< /Subtype /Video >> 17 0 R] >>';
  objects[13] = '<< /Names [(a) 14 0 R (b) 15 0 R] /Limits [(a) (b)] >>';
  objects[14] = '<< /F (poster.png) >>';
  objects[15] = '<< /F (audio.aac) /EF << /UF 16 0 R >> /Private 26 >>';
  objects[16] = '<< /Length 5 >>\nstream\nAUDIO\nendstream';
  objects[17] = '<< /Subtype /Sound /Instances [<< /Asset 15 0 R /Params << /FlashVars (foo=bar) >> >>] >>';
  objects[18] = '<< /Condition /PO /Configuration 17 0 R /Vendor 27 >>';
  return assemble(objects, 18, 1);
}

/** A measured line with a default /RL subtype and indirect calibration entries. */
export function buildMeasureReadTarget(): Uint8Array {
  const objects: string[] = [];
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = '<< /Type /Pages /Count 1 /Kids [3 0 R] /MediaBox [0 0 300 200] >>';
  objects[3] = '<< /Type /Page /Parent 2 0 R /Annots [4 0 R] >>';
  objects[4] = '<< /Type /Annot /Subtype /Line /L [0 0 16 16] /Rect [0 0 18 18] /Measure 5 0 R >>';
  objects[5] = '<< /R 6 0 R /X 7 0 R /D [8 0 R << /U (in) /C 12 /F /F /D 8 >>] /A [<< /U (sq ft) /C 1 >>] /O [9 0 R -2] >>';
  objects[6] = '(8 pt = 1 ft)';
  objects[7] = '[<< /Type /NumberFormat /U (ft) /C 0.125 >>]';
  objects[8] = '<< /U (ft) /C 1 /O /S >>';
  objects[9] = '10';
  return assemble(objects, 9, 1);
}

/** One page carrying two existing annotations: a /Text note and a /Link. */
export function buildAnnotTarget(): Uint8Array {
  const objects: string[] = [];
  objects[1] = `<< /Type /Catalog /Pages 2 0 R >>`;
  objects[2] = `<< /Type /Pages /Count 1 /Kids [3 0 R] /MediaBox [0 0 300 200] >>`;
  objects[3] = `<< /Type /Page /Parent 2 0 R /Annots [4 0 R 5 0 R] >>`;
  objects[4] = `<< /Type /Annot /Subtype /Text /Rect [10 20 30 40] /Contents (hello) /C [1 0 0] /F 4 >>`;
  objects[5] = `<< /Type /Annot /Subtype /Link /Rect [50 60 200 80] >>`;
  return assemble(objects, 5, 1);
}

/** One page carrying a single existing /Stamp annotation (standard name). */
export function buildStampReadTarget(): Uint8Array {
  const objects: string[] = [];
  objects[1] = `<< /Type /Catalog /Pages 2 0 R >>`;
  objects[2] = `<< /Type /Pages /Count 1 /Kids [3 0 R] /MediaBox [0 0 300 200] >>`;
  objects[3] = `<< /Type /Page /Parent 2 0 R /Annots [4 0 R] >>`;
  objects[4] = `<< /Type /Annot /Subtype /Stamp /Rect [10 20 110 60] /Name /Approved /F 4 >>`;
  return assemble(objects, 4, 1);
}

/** One page carrying a single existing /Highlight markup annotation. */
export function buildMarkupReadTarget(): Uint8Array {
  const objects: string[] = [];
  objects[1] = `<< /Type /Catalog /Pages 2 0 R >>`;
  objects[2] = `<< /Type /Pages /Count 1 /Kids [3 0 R] /MediaBox [0 0 300 200] >>`;
  objects[3] = `<< /Type /Page /Parent 2 0 R /Annots [4 0 R] >>`;
  objects[4] = `<< /Type /Annot /Subtype /Highlight /Rect [10 30 60 40] ` +
    `/QuadPoints [10 40 60 40 10 30 60 30] /C [1 1 0] /F 4 >>`;
  return assemble(objects, 4, 1);
}

/** Two pages; page 1 carries a URI link and a GoTo-to-page-2 link. */
export function buildLinkReadTarget(): Uint8Array {
  const objects: string[] = [];
  objects[1] = `<< /Type /Catalog /Pages 2 0 R >>`;
  objects[2] = `<< /Type /Pages /Count 2 /Kids [3 0 R 6 0 R] /MediaBox [0 0 300 200] >>`;
  objects[3] = `<< /Type /Page /Parent 2 0 R /Annots [4 0 R 5 0 R] >>`;
  objects[4] = `<< /Type /Annot /Subtype /Link /Rect [10 10 100 30] ` +
    `/A << /S /URI /URI (https://example.com) >> >>`;
  objects[5] = `<< /Type /Annot /Subtype /Link /Rect [10 40 100 60] ` +
    `/A << /S /GoTo /D [6 0 R /Fit] >> >>`;
  objects[6] = `<< /Type /Page /Parent 2 0 R >>`;
  return assemble(objects, 6, 1);
}

/** One page with no /Annots entry. */
export function buildBlankPage(): Uint8Array {
  const objects: string[] = [];
  objects[1] = `<< /Type /Catalog /Pages 2 0 R >>`;
  objects[2] = `<< /Type /Pages /Count 1 /Kids [3 0 R] /MediaBox [0 0 300 200] >>`;
  objects[3] = `<< /Type /Page /Parent 2 0 R >>`;
  return assemble(objects, 3, 1);
}

/** One page carrying a /FreeText annotation with DA, Q, IC, BS, CL, LE, IT. */
export function buildFreeTextReadTarget(): Uint8Array {
  const objects: string[] = [];
  objects[1] = `<< /Type /Catalog /Pages 2 0 R >>`;
  objects[2] = `<< /Type /Pages /Count 1 /Kids [3 0 R] /MediaBox [0 0 300 200] >>`;
  objects[3] = `<< /Type /Page /Parent 2 0 R /Annots [4 0 R] >>`;
  objects[4] = `<< /Type /Annot /Subtype /FreeText /Rect [20 20 160 90] ` +
    `/Contents (note) /DA (/Helv 14 Tf 1 0 0 rg) /Q 1 /IC [0.9 0.9 0.9] ` +
    `/BS << /Type /Border /W 2 >> /IT /FreeTextCallout ` +
    `/CL [30 30 60 60 100 80] /LE /OpenArrow /F 4 >>`;
  return assemble(objects, 4, 1);
}

/** One page carrying a /Text markup and its linked /Popup companion. */
export function buildPopupReadTarget(): Uint8Array {
  const objects: string[] = [];
  objects[1] = `<< /Type /Catalog /Pages 2 0 R >>`;
  objects[2] = `<< /Type /Pages /Count 1 /Kids [3 0 R] /MediaBox [0 0 300 200] >>`;
  objects[3] = `<< /Type /Page /Parent 2 0 R /Annots [4 0 R 5 0 R] >>`;
  objects[4] = `<< /Type /Annot /Subtype /Text /Rect [10 20 30 40] /Contents (hi) /Popup 5 0 R /F 4 >>`;
  objects[5] = `<< /Type /Annot /Subtype /Popup /Rect [40 20 240 120] /Parent 4 0 R /Open true >>`;
  return assemble(objects, 5, 1);
}

/** One page carrying /Square (with /IC + /BS), /Circle (no /IC), and /Line. */
export function buildShapeReadTarget(): Uint8Array {
  const objects: string[] = [];
  objects[1] = `<< /Type /Catalog /Pages 2 0 R >>`;
  objects[2] = `<< /Type /Pages /Count 1 /Kids [3 0 R] /MediaBox [0 0 300 200] >>`;
  objects[3] = `<< /Type /Page /Parent 2 0 R /Annots [4 0 R 5 0 R 6 0 R] >>`;
  objects[4] = `<< /Type /Annot /Subtype /Square /Rect [10 10 90 60] ` +
    `/C [0 0 1] /IC [1 1 0] /BS << /Type /Border /W 2 >> /F 4 >>`;
  objects[5] = `<< /Type /Annot /Subtype /Circle /Rect [100 10 180 60] /C [1 0 0] /F 4 >>`;
  objects[6] = `<< /Type /Annot /Subtype /Line /Rect [10 100 190 140] ` +
    `/L [20 110 180 130] /LE [/None /OpenArrow] /C [0 0 0] /F 4 >>`;
  return assemble(objects, 6, 1);
}

/** One page carrying /Polygon (with /IC + /BS), /PolyLine (with /LE), and a
 *  multi-stroke /Ink. */
export function buildPathReadTarget(): Uint8Array {
  const objects: string[] = [];
  objects[1] = `<< /Type /Catalog /Pages 2 0 R >>`;
  objects[2] = `<< /Type /Pages /Count 1 /Kids [3 0 R] /MediaBox [0 0 300 200] >>`;
  objects[3] = `<< /Type /Page /Parent 2 0 R /Annots [4 0 R 5 0 R 6 0 R] >>`;
  objects[4] = `<< /Type /Annot /Subtype /Polygon /Rect [10 10 90 60] ` +
    `/Vertices [10 10 90 10 50 60] /C [0 0 1] /IC [1 1 0] /BS << /Type /Border /W 2 >> /F 4 >>`;
  objects[5] = `<< /Type /Annot /Subtype /PolyLine /Rect [10 100 90 160] ` +
    `/Vertices [10 100 90 100 90 160] /LE [/None /OpenArrow] /C [0 0 0] /F 4 >>`;
  objects[6] = `<< /Type /Annot /Subtype /Ink /Rect [10 10 80 50] ` +
    `/InkList [[10 10 40 40] [50 50 80 20]] /C [1 0 0] /F 4 >>`;
  return assemble(objects, 6, 1);
}
