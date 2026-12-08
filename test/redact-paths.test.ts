import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { UnsupportedFeatureError } from '../src/errors.js';
import { deviceBbox } from '../src/paths.js';
import { isDict, isStream } from '../src/types.js';
import { buildMultiStreamPage, buildSharedXObjectPages } from './helpers/build-edit-pdf.js';
import { decodePng } from './helpers/decode-png.js';

it('cuts transformed fills across content streams and keeps only visible artwork in a full save', () => {
  const doc = Document.Open(buildMultiStreamPage([
    'q 0 2 -1 0 100 20 cm 1 0 0 rg /Span << /ActualText (diagram) >> BDC 0 0 30 20 re',
    'f EMC Q',
  ]));
  doc.Pages[0].Redact([[75, 40, 105, 50]]);
  const page = Document.Open(doc.Save()).Pages[0];
  const fills = page.GetPaths().filter(p => p.fill?.rgb[0] === 255);
  const boxes = fills.flatMap(p => p.subpaths.map(sub => deviceBbox([sub], p.ctm)));
  expect(boxes.sort((a, b) => a[1] - b[1])).toEqual([[80, 20, 100, 40], [80, 50, 100, 80]]);
  expect(Buffer.from(page.Contents).toString('latin1')).not.toMatch(/diagram|0 0 30 20 re/);
  const png = decodePng(page.ToImage({ scale: 1 }));
  expect([30, 45, 70].map(y => png.at(90, png.height - y))).toEqual([
    [255, 0, 0, 255], [0, 0, 0, 255], [255, 0, 0, 255],
  ]);
});

it('cuts only the touched placement of a stroked Form using the inherited line width', () => {
  const doc = Document.Open(buildSharedXObjectPages());
  const page = doc.Pages[0];
  const objects = doc.resolve(page.Resources!.get('XObject'));
  if (!isDict(objects)) throw new Error('missing test XObjects');
  const form = doc.resolve(objects.get('Fm0'));
  if (!isStream(form)) throw new Error('missing test Form');
  objects.set('Fm0', doc.allocObject({ ...form, raw: Buffer.from('0 10 m 80 10 l S') }));
  page.Dict.set('Contents', doc.allocObject({ kind: 'stream', dict: new Map(),
    raw: Buffer.from('1 0 0 RG 8 w q 1 0 0 1 10 20 cm /Fm0 Do Q q 1 0 0 1 10 80 cm /Fm0 Do Q') }));
  page.Redact([[30.5, 32, 50.5, 35]]);
  const saved = Document.Open(doc.Save()).Pages[0];
  const strokes = saved.GetPaths().filter(p => p.stroke);
  expect(strokes.filter(p => p.bbox[1] === 90)).toHaveLength(1);
  const png = decodePng(saved.ToImage({ scale: 1 }));
  for (const [x, y] of [[20, 33], [40, 30], [60, 33], [40, 93]]) {
    expect(png.at(x, png.height - y)).toEqual([255, 0, 0, 255]);
  }
  saved.GetPaths().find(p => p.fill?.rgb[0] === 0)!.Remove();
  // Independent reference drawn only with rectangles. The missing strip
  // covers the top two points of the first stroke, across its middle 20pt.
  const reference = Document.Open(buildMultiStreamPage([
    '1 0 0 rg 10 26 m 90 26 l 90 34 l 50.5 34 l 50.5 32 l 30.5 32 l 30.5 34 l 10 34 l h 10 86 80 8 re f',
  ]));
  const actual = decodePng(saved.ToImage({ scale: 1 }));
  const expected = decodePng(reference.Pages[0].ToImage({ scale: 1 }));
  expect(Buffer.from(actual.data).equals(Buffer.from(expected.data))).toBe(true);
});

it('removes a fully covered curve from the reopened stream and leaves a disjoint curve intact', () => {
  const inside = '10 10 m 20 35 40 15 50 45 c S', outside = '100 100 m 110 125 130 105 140 135 c S';
  const doc = Document.Open(buildMultiStreamPage([inside + ' ' + outside]));
  doc.Pages[0].Redact([[0, 0, 60, 60]]);
  const paths = Document.Open(doc.Save()).Pages[0].GetPaths().filter(p => p.stroke);
  expect(paths.map(p => p.bbox)).toEqual([[100, 100, 140, 135]]);
});

it('cuts a transformed stroke against page coordinates and restores the original fill color', () => {
  const doc = Document.Open(buildMultiStreamPage([
    '0 1 0 rg q 0 2 -1 0 90 10 cm 0 0 1 RG 6 w 0 10 m 30 10 l S Q 15 15 10 10 re f',
  ]));
  doc.Pages[0].Redact([[77, 25, 82, 45]]);
  const saved = Document.Open(doc.Save()).Pages[0];
  saved.GetPaths().find(p => p.fill?.rgb[0] === 0 && p.fill.rgb[1] === 0 && p.fill.rgb[2] === 0)!.Remove();
  const expected = Document.Open(buildMultiStreamPage([
    '0 0 1 rg 77 10 6 15 re 82 25 1 20 re 77 45 6 25 re f 0 1 0 rg 15 15 10 10 re f',
  ]));
  const render = (page: typeof saved) => Buffer.from(decodePng(page.ToImage({ scale: 1 })).data);
  expect(render(saved).equals(render(expected.Pages[0]))).toBe(true);
});

it('refuses to outline a partially covered stroke with different fill and stroke alpha', () => {
  const doc = Document.Open(buildMultiStreamPage(['/A gs 8 w 10 30 m 90 30 l S']));
  const page = doc.Pages[0];
  page.Resources!.set('ExtGState', new Map([['A', new Map([['CA', 0.4]])]]));
  const before = doc.Save();
  expect(() => page.Redact([[30, 32, 50, 35]])).toThrow(UnsupportedFeatureError);
  expect(doc.Save()).toEqual(before);
});

it.each(['0 0 80 80 re W f', '[4 2] 0 d 0 30 m 80 30 l S'])(
  'refuses a partial clipping paint or dashed stroke before changing its source', body => {
    const doc = Document.Open(buildMultiStreamPage([body]));
    const before = doc.Save();
    expect(() => doc.Pages[0].Redact([[20, 20, 50, 50]])).toThrow(UnsupportedFeatureError);
    expect(doc.Save()).toEqual(before);
  });

it('refuses a crossing cubic before publishing any earlier fill or text edits', () => {
  const doc = Document.Open(buildMultiStreamPage([
    '0 0 90 90 re f BT /F1 14 Tf 10 10 Td (private) Tj ET 0 0 m 30 80 70 80 100 0 c S',
  ]));
  const before = doc.Save();
  expect(() => doc.Pages[0].Redact([[10, 10, 55, 60]])).toThrow(UnsupportedFeatureError);
  expect(doc.Save()).toEqual(before);
});

it.each(['marks', 'search'])('preflights vector geometry on later pages before applying document %s', mode => {
  const doc = Document.Open(buildSharedXObjectPages());
  for (const [i, page] of doc.Pages.entries()) {
    const body = 'q 1 0 0 1 50 50 cm /Fm0 Do Q ' + (i ? '40 45 m 65 80 75 40 95 60 c S' : '');
    page.Dict.set('Contents', doc.allocObject({ kind: 'stream', dict: new Map(), raw: Buffer.from(body) }));
    if (mode === 'marks') page.AddRedact({ rect: [50, 50, 80, 65] });
  }
  const before = doc.Save();
  expect(() => mode === 'marks' ? doc.ApplyRedactions() : doc.RedactText('shared')).toThrow(UnsupportedFeatureError);
  expect(doc.Save()).toEqual(before);
});

it('preserves the visual reference outside overlapping cuts on a sheared fill, including on a second edit', () => {
  const doc = Document.Open(buildMultiStreamPage(['q 1 0.5 0 1 20 20 cm 1 0 0 rg 0 0 80 50 re f Q']));
  const page = doc.Pages[0];
  const before = decodePng(page.ToImage({ scale: 1 }));
  page.Redact([[40, 35, 55, 75], [50, 55, 70, 80]]);
  const first = Document.Open(doc.Save());
  first.Pages[0].Redact([[72, 50, 90, 85]]);
  const saved = Document.Open(first.Save()).Pages[0];
  const png = decodePng(saved.ToImage({ scale: 1 }));
  for (const [x, y] of [[30, 45], [45, 80], [65, 50], [77, 90], [95, 70]]) {
    expect(png.at(x, png.height - y)).toEqual(before.at(x, before.height - y));
  }
  // Remove the marker fills from the reopened file. No piece of the original
  // artwork may reappear, regardless of the marker's colour or opacity.
  for (;;) {
    const marker = saved.GetPaths().find(p => p.fill?.rgb[0] === 0);
    if (!marker) break;
    marker.Remove();
  }
  const uncovered = decodePng(saved.ToImage({ scale: 1 }));
  for (const [x, y] of [[45, 50], [60, 65], [80, 68]]) {
    expect(uncovered.at(x, uncovered.height - y)).toEqual([255, 255, 255, 255]);
  }
});
