import { describe, expect, it } from 'vitest';
import { Document, UnsupportedFeatureError, parseContentStream, type Page } from '../src/index.js';
import { pageContentStreams, streamOf } from '../src/pagecontent.js';
import { enc } from '../src/serialize.js';
import { buildBlankPage } from './helpers/build-annot-target.js';
import { decodePng } from './helpers/decode-png.js';

const blank = () => Document.Open(buildBlankPage());
const reopen = (doc: Document, incremental = false) =>
  Document.Open(doc.Save(incremental ? { incremental: true } : { compressed: true }));
const pixels = (page: Page) => Buffer.from(decodePng(page.ToImage()).data);
function balanced(page: Page) {
  const depths = [0, 0, 0];
  for (const { operator } of parseContentStream(page.Contents)) {
    if (operator === 'q') depths[0]++;
    if (operator === 'Q') depths[0]--;
    if (operator === 'BMC' || operator === 'BDC') depths[1]++;
    if (operator === 'EMC') depths[1]--;
    if (operator === 'BT') depths[2]++;
    if (operator === 'ET') depths[2]--;
    expect(Math.min(...depths)).toBeGreaterThanOrEqual(0);
  }
  expect(depths).toEqual([0, 0, 0]);
}

const prefix = '% keep bytes\n/Span <</MCID 19>> BDC q 0 0 1 rg 4 5 10 10 re f Q EMC\n';
const suffix = '\n/Artifact BMC q 0 1 0 rg 255 170 15 15 re f Q EMC\n';
function block(id: number, x = 20, y = 40, dx = 0, dy = 0, hidden = false) {
  return `/AspStamp <</StampId ${id} /X ${x} /Y ${y} /Dx ${dx} /Dy ${dy} /Hidden ${hidden}>> BDC q 1 0 0 1 ${dx} ${dy} cm` +
    (hidden ? ' 0 0 0 0 re W n' : '') + '\n' +
    `/Span BMC 1 0 0 rg ${x} ${y} 30 14 re f EMC\nQ EMC\n`;
}
function cpp(...parts: string[]) {
  const doc = blank();
  doc.Pages[0].Dict.set('Contents', parts.map(s => doc.allocObject(streamOf(enc(s)))));
  return doc;
}

describe('reversible content stamp edits', () => {
  it.each([false, true])('moves from the original text anchor and restores tagged pixels, incremental=%s', incremental => {
    const doc = blank(), page = doc.Pages[0];
    const tag = doc.CreateStructTree().Append('P');
    page.AddText('Review', 95, 50, { stampId: 'draft', align: 'center', rotate: 20, tag });
    const moved = reopen(doc), p = moved.Pages[0];
    const before = pixels(p);
    expect(p.MoveContentStamps('draft', 130, 45)).toBe(1);
    expect(p.MoveContentStamps('draft', 180, 90)).toBe(1);
    const expected = blank();
    expected.Pages[0].AddText('Review', 180, 90, { align: 'center', rotate: 20 });
    expect(pixels(p).equals(pixels(expected.Pages[0]))).toBe(true);
    expect(p.MoveContentStamps('draft', 180, 90)).toBe(0);
    expect(p.HideContentStamps('draft')).toBe(1);
    expect(p.HideContentStamps('draft')).toBe(0);
    const hidden = reopen(moved, incremental), h = hidden.Pages[0];
    expect(pixels(h).equals(pixels(blank().Pages[0]))).toBe(true);
    expect(h.InspectContentStamps().stamps[0]).toMatchObject({ x: 95, y: 50, dx: 85, dy: 40, hidden: true });
    expect(hidden.GetStructTree()!.Children[0].GetText()).toBe('Review');
    expect(h.ShowContentStamps('draft')).toBe(1);
    expect(h.ShowContentStamps('draft')).toBe(0);
    expect(pixels(h).equals(pixels(expected.Pages[0]))).toBe(true);
    expect(h.MoveContentStamps('draft', 95, 50)).toBe(1);
    expect(pixels(h).equals(before)).toBe(true);
    balanced(h);
    expect(h.RemoveContentStamps('draft')).toBe(1);
    expect(reopen(hidden).GetStructTree()!.Children[0].ContentItems).toEqual([]);
  });

  it('updates several C++ blocks within a shared stream, retaining other IDs and surrounding bytes', () => {
    const untouched = block(9, 170, 55);
    const doc = cpp(prefix + block(7, 20, 40, 4, 2) + untouched + block(7, 25, 30) + suffix);
    const other = doc.AddPage().page;
    const shared = doc.allocObject(doc.Pages[0].Dict.get('Contents')!);
    for (const page of doc.Pages) page.Dict.set('Contents', shared);
    const reopened = reopen(doc), [page, sibling] = reopened.Pages;
    const original = sibling.Contents;
    expect(page.MoveContentStamps(7, 90, 85)).toBe(2);
    expect(page.MoveContentStamps(7, 110, 125)).toBe(2);
    expect(page.HideContentStamps(7)).toBe(2);
    const saved = reopen(reopened, true), result = saved.Pages[0];
    expect(saved.Pages[1].Contents).toEqual(original);
    expect(result.InspectContentStamps().stamps).toMatchObject([
      { id: 7, dx: 90, dy: 85, hidden: true }, { id: 9, dx: 0, dy: 0, hidden: false },
      { id: 7, dx: 85, dy: 95, hidden: true },
    ]);
    const control = cpp(prefix + untouched + suffix).Pages[0];
    expect(pixels(result).equals(pixels(control))).toBe(true);
    expect(result.ShowContentStamps(7)).toBe(2);
    expect(pixels(result).equals(pixels(cpp(prefix + block(7, 110, 125) + untouched + suffix).Pages[0]))).toBe(true);
    const text = Buffer.from(result.Contents).toString('latin1');
    expect(text.startsWith(prefix)).toBe(true);
    expect(text).toContain(untouched);
    expect(text.endsWith(suffix)).toBe(true);
    balanced(result);
    expect(result.RemoveContentStamps(7)).toBe(2);
    expect(result.RemoveContentStamps(7)).toBe(0);
    const out = reopen(saved);
    expect(out.Pages[0].GetContentStamps()).toEqual([{ id: 9, kind: 'text' }]);
    expect(out.Pages[1].Contents).toEqual(original);
    expect(pixels(out.Pages[0]).equals(pixels(control))).toBe(true);
    balanced(out.Pages[0]);
  });

  it('moves and restores image and rotated page placements with shared typed IDs', () => {
    const artwork = blank().Pages[0];
    artwork.Graphics().setFillColor([1, 0, 0]).rect(0, 0, 300, 200).fill().apply();
    const png = artwork.ToImage();
    const draw = (x: number, y: number) => {
      const doc = blank(), page = doc.Pages[0];
      page.AddImage(png, [x, y, 35, 18], { stampId: 7 });
      page.StampWith(artwork, { stampId: 7, rotate: 90, rect: [x, y, x + 20, y + 40] });
      page.AddText('Keep', 230, 20, { stampId: '7' });
      return doc;
    };
    const doc = reopen(draw(30, 40)), page = doc.Pages[0];
    const untouched = pageContentStreams(doc, page).at(-1);
    expect(page.HideContentStamps(7)).toBe(2);
    expect(page.MoveContentStamps(7, 110, 90)).toBe(2);
    expect(pageContentStreams(doc, page).at(-1)).toBe(untouched);
    const out = reopen(doc).Pages[0];
    expect(out.ShowContentStamps(7)).toBe(2);
    expect(pixels(out).equals(pixels(draw(110, 90).Pages[0]))).toBe(true);
    expect(out.RemoveContentStamps(7)).toBe(2);
    expect(out.GetContentStamps()).toEqual([{ id: '7', kind: 'text' }]);
    balanced(out);
  });

  it('edits legacy stream identities and C++ blocks together without moving a shared page', () => {
    const doc = cpp(block(5, 10, 10, 20, 0, true)), page = doc.Pages[0];
    page.AddText('Legacy', 30, 40, { stampId: 5 });
    const stream = pageContentStreams(doc, page).at(-1)!;
    for (const key of [...stream.dict.keys()]) if (key !== 'AsposeStampID' && key !== 'AsposeStampKind') stream.dict.delete(key);
    const other = doc.AddPage().page;
    other.Dict.set('Contents', page.Dict.get('Contents')!);
    other.Dict.set('Resources', page.Dict.get('Resources')!);
    const original = other.Contents;
    expect(page.MoveContentStamps(5, 55, 60)).toBe(2);
    expect(page.ShowContentStamps(5)).toBe(1);
    const out = reopen(doc);
    expect(out.Pages[0].InspectContentStamps().stamps).toMatchObject([
      { x: 10, y: 10, dx: 45, dy: 50, hidden: false },
      { x: 30, y: 40, dx: 25, dy: 20, hidden: false },
    ]);
    expect(out.Pages[1].Contents).toEqual(original);
    expect(out.Pages[0].RemoveContentStamps(5)).toBe(2);
    expect(out.Pages[0].GetContentStamps()).toEqual([]);
    balanced(out.Pages[0]);
  });

  it('handles a block spanning several streams and leaves surrounding scopes balanced', () => {
    const body = block(42), split = body.indexOf('BDC');
    const doc = cpp(prefix + '/Span BMC ' + body.slice(0, split), body.slice(split, -6), 'Q EMC EMC' + suffix);
    const page = doc.Pages[0];
    expect(page.HideContentStamps(42)).toBe(1);
    expect(page.MoveContentStamps(42, 140, 50)).toBe(1);
    expect(page.ShowContentStamps(42)).toBe(1);
    balanced(page);
    expect(page.RemoveContentStamps(42)).toBe(1);
    expect(page.GetContentStamps()).toEqual([]);
    balanced(page);
  });

  it('detaches only the tag inside a removed block and keeps tags during visibility changes', () => {
    const doc = blank(), page = doc.Pages[0];
    const tag = doc.CreateStructTree().Append('P');
    page.AddText('Inside', 20, 40, { tag });
    const body = Buffer.from(page.Contents).toString('ascii');
    const stamped = block(16).replace('/Span BMC 1 0 0 rg 20 40 30 14 re f EMC', body);
    page.Dict.set('Contents', doc.allocObject(streamOf(enc(stamped))));
    page.AddText('Outside', 10, 160, { tag });
    page.HideContentStamps(16);
    const saved = reopen(doc);
    expect(saved.GetStructTree()!.Children[0].ContentItems).toHaveLength(2);
    expect(saved.Pages[0].RemoveContentStamps(16)).toBe(1);
    const out = reopen(saved, true), p = out.GetStructTree()!.Children[0];
    expect(p.ContentItems.map(k => k.kind === 'mcid' && k.mcid)).toEqual([1]);
    expect(p.GetText()).toBe('Outside');
  });

  it('preserves the original stream bytes through repeated hide/show and rejects a conflicting clip', () => {
    const doc = blank(), page = doc.Pages[0];
    page.AddText('round trip', 50, 90, { stampId: 0 });
    const before = page.Contents;
    for (let i = 0; i < 3; i++) {
      expect(page.HideContentStamps(0)).toBe(1);
      expect(page.ShowContentStamps(0)).toBe(1);
    }
    expect(Buffer.from(page.Contents).equals(Buffer.from(before))).toBe(true);
    const bad = cpp(block(0, 20, 40, 0, 0, true).replace('0 0 0 0 re', '0 0 40 30 re'));
    const bytes = bad.Save();
    expect(() => bad.Pages[0].ShowContentStamps(0)).toThrow(UnsupportedFeatureError);
    expect(bad.Save()).toEqual(bytes);
  });

  it('refuses to insert a wrapper between an operand and its operator in the next stream', () => {
    const doc = cpp('q 1 0 0 1 0 0 cm Q /Span', '<< /MCID 2 >> BDC EMC'), p = doc.Pages[0];
    const stream = pageContentStreams(doc, p)[0];
    stream.dict.set('AsposeStampID', 55);
    stream.dict.set('AsposeStampKind', { kind: 'name', name: 'image' });
    const before = doc.Save();
    expect(() => p.HideContentStamps(55)).toThrow(UnsupportedFeatureError);
    expect(doc.Save()).toEqual(before);
  });

  it('rejects overlapping or unbalanced targets atomically and validates arguments even without matches', () => {
    for (const bad of [block(1).replace('Q EMC', 'Q Q EMC'), '/AspStamp <</StampId 1>> BDC ' + block(2) + ' EMC']) {
      const doc = cpp(block(1), bad), page = doc.Pages[0], before = doc.Save();
      expect(() => page.HideContentStamps(1)).toThrow(UnsupportedFeatureError);
      expect(() => page.RemoveContentStamps(1)).toThrow(UnsupportedFeatureError);
      expect(doc.Save()).toEqual(before);
    }
    const doc = blank(), page = doc.Pages[0], before = doc.Save();
    expect(() => page.MoveContentStamps('id', 3, NaN)).toThrow(TypeError);
    expect(() => page.HideContentStamps('')).toThrow(TypeError);
    expect(page.ShowContentStamps(9)).toBe(0);
    expect(doc.Save()).toEqual(before);
  });
});
