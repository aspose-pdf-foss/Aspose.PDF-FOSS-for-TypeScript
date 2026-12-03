import { describe, expect, it } from 'vitest';
import { LoadLimits } from '../src/loadlimits.js';
import { buildOoxmlPackage, type OoxmlPart, type OoxmlRelationship } from '../src/ooxml.js';
import { openOpc } from '../src/opcread.js';
import { readXlsxPictures } from '../src/xlsxpictures.js';
import { parsePart } from '../src/xlsxparts.js';
import { buildJpeg, buildPngRgb } from './helpers/build-embed-images.js';

const sheetPart = 'book/tabs/first.xml';
const drawingPart = 'other/draw.xml';
const png = buildPngRgb();
const jpeg = buildJpeg(3, 5, 3);
const utf8 = (text: string) => new TextEncoder().encode(text);

function fixture(anchors: string, strict = false, drawingId = 'draw') {
  const base = strict ? 'http://purl.oclc.org/ooxml/' : 'http://schemas.openxmlformats.org/';
  const version = strict ? '/' : '/2006/';
  const ss = base + 'spreadsheetml' + version + 'main';
  const rel = base + 'officeDocument' + version + 'relationships';
  const dr = base + 'drawingml' + version;
  const sheet = utf8(`<worksheet xmlns="${ss}" xmlns:r="${rel}"><sheetData/><drawing r:id="${drawingId}"/></worksheet>`);
  const drawing = utf8(`<d:wsDr xmlns:d="${dr}spreadsheetDrawing" xmlns:a="${dr}main" xmlns:r="${rel}">${anchors}</d:wsDr>`);
  const parts: OoxmlPart[] = [
    { path: sheetPart, bytes: sheet, contentType: 'application/xml' },
    { path: drawingPart, bytes: drawing, contentType: 'application/xml' },
    { path: 'media/a.bin', bytes: png, contentType: 'image/png' },
    { path: 'media/b.bin', bytes: jpeg, contentType: 'image/jpeg' },
  ];
  const image = (id: string, target: string, external = false): OoxmlRelationship =>
    ({ source: drawingPart, id, type: rel + '/image', target, external });
  const pkg = openOpc(buildOoxmlPackage(parts, [
    { source: sheetPart, id: 'draw', type: rel + '/drawing', target: '../../other/draw.xml' },
    { source: sheetPart, id: 'externalDraw', type: rel + '/drawing', target: 'https://example.invalid/x', external: true },
    image('png', '../media/a.bin'), image('jpeg', '../media/b.bin'), image('another', '../MEDIA/A.BIN'),
    image('missing', '../media/gone.png'), image('outside', 'https://example.invalid/a.png', true),
  ]));
  const root = parsePart(pkg, sheetPart, LoadLimits.defaults);
  return readXlsxPictures(pkg, sheetPart, root, LoadLimits.defaults);
}

const point = (tag: 'from' | 'to', col: number, row: number) =>
  `<d:${tag}><d:col>${col}</d:col><d:colOff>6350</d:colOff><d:row>${row}</d:row><d:rowOff>38100</d:rowOff></d:${tag}>`;
const pic = (ref: string, shape = '', fill = '') =>
  `<d:pic><d:blipFill><a:blip ${ref}/>${fill}</d:blipFill><d:spPr>${shape}</d:spPr></d:pic>`;
const one = (object: string) => `<d:oneCellAnchor>${point('from', 2, 4)}<d:ext cx="50800" cy="63500"/>${object}<d:clientData/></d:oneCellAnchor>`;

describe('SpreadsheetML picture anchors', () => {
  it.each([false, true])('resolves both relationship hops and converts all three anchor types (Strict %s)', strict => {
    const result = fixture(one(pic('r:embed="png"'))
      + `<d:twoCellAnchor>${point('from', 3, 6)}${point('to', 8, 15)}${pic('r:embed="jpeg"')}</d:twoCellAnchor>`
      + `<d:absoluteAnchor><d:pos x="12700" y="25400"/><d:ext cx="38100" cy="50800"/>${pic('r:embed="another"', '<a:xfrm rot="0" flipV="0"/>')}</d:absoluteAnchor>`, strict);
    expect(result.skipped).toEqual([]);
    expect(result.pictures).toEqual([
      { from: { row: 4, column: 2, dx: 0.5, dy: 3 }, width: 4, height: 5, bytes: png },
      { from: { row: 6, column: 3, dx: 0.5, dy: 3 }, to: { row: 15, column: 8, dx: 0.5, dy: 3 }, bytes: jpeg },
      { from: { row: 0, column: 0, dx: 1, dy: 2 }, width: 3, height: 4, bytes: png },
    ]);
    expect(result.pictures[0].bytes).toBe(result.pictures[2].bytes);
  });

  it('reports absent or external relationships and preserves other placements', () => {
    const result = fixture(['r:link="outside"', 'r:embed="outside"', 'r:embed="missing"', 'r:embed="absent"', 'r:embed="png"']
      .map(ref => one(pic(ref))).join(''));
    expect(result.pictures).toHaveLength(1);
    expect(result.skipped).toHaveLength(4);
    expect(result.skipped.join(' ')).toMatch(/external/i);
    expect(result.skipped.join(' ')).toMatch(/missing/i);
    expect(fixture('', false, 'externalDraw').skipped.join(' ')).toMatch(/external/i);
  });

  it('names unsupported graphic frames, rotated or cropped pictures and invalid coordinates', () => {
    const result = fixture(one('<d:graphicFrame/>') + one(pic('r:embed="png"', '<a:xfrm rot="300000"/>'))
      + one(pic('r:embed="png"', '', '<a:srcRect l="20000"/>'))
      + one(pic('r:embed="png"')).replace('<d:col>2</d:col>', '<d:col>16384</d:col>'));
    expect(result.pictures).toHaveLength(0);
    expect(result.skipped).toHaveLength(4);
    expect(result.skipped[0]).toContain('graphicFrame');
    expect(result.skipped[1]).toMatch(/rotat/i);
    expect(result.skipped[2]).toMatch(/crop/i);
    expect(result.skipped[3]).toMatch(/anchor|coordinate/i);
  });
});
