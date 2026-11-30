import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { LinkAnnotation } from '../src/annotation.js';
import { name, ref } from '../src/types.js';
import { buildSimpleTextPdf, buildMultiPageTextPdf, buildMixedType0Pdf, buildType0Pdf } from './helpers/build-text-pdf.js';

const line = (s: string) => `BT /F1 12 Tf 1 0 0 1 40 140 Tm (${s}) Tj ET`;
const make = (s: string) => Document.Open(buildSimpleTextPdf(line(s)));
const reopen = (d: Document) => Document.Open(d.Save());
const uri = (s: string) => ({ type: 'uri' as const, uri: s });
const phrase = { phrase: 'Contact', target: uri('https://example.org/contact') };

it('previews URLs and email addresses without editing and applies the same decisions once', () => {
  const doc = make('See https://a.test/path, www.a.test and bob@a.test.');
  const before = doc.Save();
  const preview = doc.PreviewTextLinks();
  expect(preview.counts.create).toBe(3);
  expect(doc.isModifiedInternal()).toBe(false);
  expect(doc.Save()).toEqual(before);
  expect(doc.ApplyTextLinks()).toEqual(preview);
  const result = reopen(doc);
  expect(result.Pages[0].Annotations.map(a => (a as LinkAnnotation).Action)).toEqual([
    uri('https://a.test/path'), uri('http://www.a.test'), uri('mailto:bob@a.test'),
  ]);
  expect(result.ApplyTextLinks().counts.alreadyLinked).toBe(3);
  expect(result.isModifiedInternal()).toBe(false);
  expect(result.Pages[0].Annotations).toHaveLength(3);
});

it('places a 90-degree link over the transformed glyphs in page coordinates', () => {
  const doc = Document.Open(buildSimpleTextPdf('BT /F1 12 Tf 0 1 -1 0 100 40 Tm (Contact) Tj ET'));
  doc.Pages[0].Rotate = 90;
  const before = doc.Pages[0].Contents;
  doc.ApplyTextLinks(phrase);
  const out = reopen(doc);
  const link = out.Pages[0].Annotations[0] as LinkAnnotation;
  // Helvetica advances for "Contact" total 3446/1000 em. Its 12pt em extends left.
  const expected = [88, 40, 100, 40 + 3.446 * 12];
  link.Rect!.forEach((v, i) => expect(v).toBeCloseTo(expected[i], 4));
  const points = link.Dict.get('QuadPoints') as number[];
  const corners = [100, 40, 100, expected[3], 88, expected[3], 88, 40];
  expect(points).toHaveLength(corners.length);
  points.forEach((v, i) => expect(v).toBeCloseTo(corners[i], 8));
  expect(out.Pages[0].Contents).toEqual(before);
  expect(out.ApplyTextLinks(phrase).counts.alreadyLinked).toBe(1);
});

it('reports repeated phrases and supports selecting one occurrence or all across pages', () => {
  const doc = Document.Open(buildMultiPageTextPdf([line('Contact'), line('Contact')]));
  const options = {phrase: 'Contact', target: {type: 'goto' as const, page: 2}};
  const preview = doc.ApplyTextLinks(options);
  expect(preview.counts.ambiguous).toBe(2);
  expect(preview.matches.map(m => m.page)).toEqual([1, 2]);
  expect(doc.isModifiedInternal()).toBe(false);
  expect(doc.ApplyTextLinks({...options, occurrence: 2}).counts.create).toBe(1);
  expect(doc.Pages[0].Annotations).toHaveLength(0);
  const counts = doc.ApplyTextLinks({...options, occurrence: 'all'}).counts;
  expect(counts).toMatchObject({create: 1, alreadyLinked: 1});
  expect(reopen(doc).ValidateNavigation().Passed).toBe(true);
});

it('preserves a conflicting exact link and updates the same annotation on explicit replacement', () => {
  const doc = make('Contact');
  const page = doc.Pages[0];
  const original = page.AddLink({rect: page.Search('Contact')[0].quads[0], action: uri('old'), border: 2});
  original.Dict.set('Custom', name('kept'));
  expect(doc.ApplyTextLinks(phrase).counts.conflict).toBe(1);
  expect(original.Action).toEqual(uri('old'));
  const replace = {...phrase, existing: 'replace' as const};
  expect(doc.PreviewTextLinks(replace).counts.update).toBe(1);
  expect(doc.ApplyTextLinks(replace).counts.update).toBe(1);
  expect(original.Action).toEqual(phrase.target);
  expect(original.BorderWidth).toBe(2);
  expect(original.Dict.get('Custom')).toEqual(name('kept'));
  expect(reopen(doc).ApplyTextLinks(replace).counts.alreadyLinked).toBe(1);
});

it('keeps partial and competing overlaps ambiguous even with replacement enabled', () => {
  for (const competing of [false, true]) {
    const doc = make('Contact');
    const page = doc.Pages[0], rect = page.Search('Contact')[0].quads[0];
    page.AddLink({rect: competing ? rect : [rect[0], rect[1], rect[2] - 3, rect[3]], action: uri('old')});
    if (competing) page.AddLink({rect, action: uri('other')});
    expect(doc.ApplyTextLinks({...phrase, existing: 'replace'}).counts.conflict).toBe(1);
    expect(page.Annotations).toHaveLength(competing ? 2 : 1);
  }
});

it('rejects invalid occurrence and local page targets before writing', () => {
  const doc = make('Contact');
  expect(() => doc.ApplyTextLinks({...phrase, occurrence: 2})).toThrow(RangeError);
  expect(() => doc.ApplyTextLinks({...phrase, target: {type: 'goto', page: 2}})).toThrow(RangeError);
  expect(doc.Pages[0].Annotations).toHaveLength(0);
  expect(doc.isModifiedInternal()).toBe(false);
});

it('recognizes an existing link whose coverage is split into two quadrilaterals', () => {
  const doc = make('Contact'), page = doc.Pages[0];
  const rect = page.Search('Contact')[0].quads[0];
  const [x, y, r, t] = rect, mid = (x + r) / 2;
  const link = page.AddLink({rect, action: phrase.target});
  link.Dict.set('QuadPoints', [mid,y,r,y,r,t,mid,t, x,y,mid,y,mid,t,x,t]);
  expect(reopen(doc).PreviewTextLinks(phrase).counts.alreadyLinked).toBe(1);
  // Identical outer bounds, but a gap in the middle is not equivalent.
  link.Dict.set('QuadPoints', [mid+1,y,r,y,r,t,mid+1,t, x,y,mid,y,mid,t,x,t]);
  expect(reopen(doc).ApplyTextLinks({...phrase, existing: 'replace'}).counts.conflict).toBe(1);
});

it('keeps separate lines clickable without covering the gap between them', () => {
  const doc = Document.Open(buildSimpleTextPdf('BT /F1 12 Tf 1 0 0 1 40 140 Tm (First) Tj 0 -32 Td (Second) Tj ET'));
  doc.Pages[0].AddLink({rect: [40, 126, 60, 132], action: uri('in the gap')});
  const opts = {...phrase, phrase: 'First\nSecond'};
  expect(doc.ApplyTextLinks(opts).counts.create).toBe(1);
  const out = reopen(doc);
  expect(out.Pages[0].Annotations[1].Dict.get('QuadPoints')).toHaveLength(16);
  expect(out.ApplyTextLinks(opts).counts.alreadyLinked).toBe(1);
});

it('counts overlapping literal occurrences and permits selecting the second one', () => {
  const doc = make('banana'), options = {...phrase, phrase: 'ana'};
  expect(doc.PreviewTextLinks(options).counts.ambiguous).toBe(2);
  expect(doc.ApplyTextLinks({...options, occurrence: 'all'}).counts.conflict).toBe(2);
  expect(doc.ApplyTextLinks({...options, occurrence: 2}).counts.create).toBe(1);
  expect(reopen(doc).ApplyTextLinks({...options, occurrence: 2}).counts.alreadyLinked).toBe(1);
});

it('repairs a malformed local view only on explicit replacement', () => {
  const doc = make('Contact'), p = doc.Pages[0];
  const link = p.AddLink({rect: p.Search('Contact')[0].quads[0], action: uri('old')});
  link.Dict.delete('A');
  link.Dict.set('Dest', [doc.pageRef(1), name('Bogus')]);
  const options = {phrase: 'Contact', target: {type: 'goto' as const, page: 1}};
  expect(doc.PreviewTextLinks(options).counts.conflict).toBe(1);
  expect(doc.ApplyTextLinks({...options, existing: 'replace'}).counts.update).toBe(1);
  expect(reopen(doc).ValidateNavigation().Passed).toBe(true);
});

it('recognizes a narrow transformed click region after reopening', () => {
  const doc = Document.Open(buildSimpleTextPdf('BT /F1 12 Tf 1 0 0 0.000004 40 140 Tm (Contact) Tj ET'));
  expect(doc.ApplyTextLinks(phrase).counts.create).toBe(1);
  const out = reopen(doc);
  expect(out.ApplyTextLinks(phrase).counts.alreadyLinked).toBe(1);
  expect(out.Pages[0].Annotations).toHaveLength(1);
});

it('matches painted text even when an invisible text overlay occupies the same space', () => {
  const doc = Document.Open(buildSimpleTextPdf(line('Contact') + '\nBT /F1 12 Tf 3 Tr 1 0 0 1 40 140 Tm (Contact) Tj ET'));
  expect(doc.ApplyTextLinks(phrase).counts.create).toBe(1);
  expect(reopen(doc).ApplyTextLinks(phrase).counts.alreadyLinked).toBe(1);
});

it('links vertical writing along its transformed writing axis', () => {
  const cmap = '1 begincodespacerange\n<0000> <ffff>\nendcodespacerange\n1 beginbfrange\n<0001> <0003> <0041>\nendbfrange';
  const doc = Document.Open(buildType0Pdf('BT /F1 12 Tf 0 1 -1 0 50 80 Tm <000100020003> Tj ET',
    cmap, {encoding: 'Identity-V'}));
  const options = {...phrase, phrase: 'ABC'};
  expect(doc.ApplyTextLinks(options).counts.create).toBe(1);
  const out = reopen(doc);
  expect(out.Pages[0].Annotations[0].Rect).toEqual([50, 74, 86, 86]);
  expect(out.ApplyTextLinks(options).counts.alreadyLinked).toBe(1);
});

it('retains vertical-column reading order when selecting a phrase on a mixed-writing page', () => {
  const cmap = '1 begincodespacerange\n<0000> <ffff>\nendcodespacerange\n1 beginbfrange\n<0001> <0003> <0041>\nendbfrange';
  const bytes = buildMixedType0Pdf('BT /F1 12 Tf 1 0 0 1 20 140 Tm (ABC) Tj ET\n'
    + 'BT /F2 12 Tf 1 0 0 1 150 280 Tm <000100020003> Tj ET', cmap);
  const doc = Document.Open(Buffer.from(Buffer.from(bytes).toString('latin1').replace('/Identity-H ', '/Identity-V '), 'latin1'));
  const options = {...phrase, phrase: 'ABC', occurrence: 1};
  const report = doc.ApplyTextLinks(options);
  expect(report.matches[0].rect).toEqual(doc.Pages[0].Search('ABC')[0].quads[0]);
  expect(reopen(doc).Pages[0].Annotations[0].Rect).toEqual([144, 244, 156, 280]);
});

it('preserves nonzero page generations on existing and newly created local links', () => {
  const original = Buffer.from(buildSimpleTextPdf(line('Contact More'))).toString('latin1');
  const offset = String(original.indexOf('3 0 obj')).padStart(10, '0');
  const bytes = original.replace('3 0 obj', '3 1 obj').replace('/Kids [3 0 R]', '/Kids [3 1 R]')
    .replace(offset + ' 00000 n', offset + ' 00001 n');
  const doc = Document.Open(Buffer.from(bytes, 'latin1')), p = doc.Pages[0];
  const first = p.AddLink({rect: p.Search('Contact')[0].quads[0], action: uri('old')});
  first.Dict.delete('A');
  first.Dict.set('Dest', [ref(3, 1), name('Fit')]);
  const target = {type: 'goto' as const, page: 1};
  expect(doc.PreviewTextLinks({phrase: 'Contact', target}).counts.alreadyLinked).toBe(1);
  expect(doc.ApplyTextLinks({phrase: 'More', target}).counts.create).toBe(1);
  const out = Document.Open(doc.Save({incremental: true}));
  expect(out.ValidateNavigation().Passed).toBe(true);
  expect(out.Pages[0].Annotations[1].Dict.get('P')).toEqual(ref(3, 1));
});
