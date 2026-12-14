import { expect, it } from 'vitest';
import { Document, PageFormat, UnsupportedFeatureError, type Page } from '../src/index.js';
import { isDict, isStream, name } from '../src/types.js';
import { pageContentStreams } from '../src/pagecontent.js';
import { buildPlacementEditPdf, buildImagePlacementPdf } from './helpers/build-image-placement-pdf.js';
import { buildPngRgbWith, buildPngRgba } from './helpers/build-embed-images.js';
import { decodePng } from './helpers/decode-png.js';

const blue = [0, 0, 255, 255], green = [0, 255, 0, 255], white = [255, 255, 255, 255];
const red = [255, 0, 0, 255], pink = [255, 127, 127, 255];
const png = buildPngRgbWith(1, 1, [255, 0, 0], 0);
const original = [blue, green, blue, green];
function colors(page: Page) {
  const image = decodePng(page.ToImage());
  return [10, 30, 50, 70].map(x => image.at(x, 10));
}

for (const scope of ['page', 'inherited', 'own'] as const) {
  for (const index of [2, 3]) {
    const kind = index === 2 ? 'xobject' : 'inline';
    it(`hides only the second ${kind} draw with ${scope} resources`, () => {
      const doc = Document.Open(buildPlacementEditPdf(scope));
      const [page, other] = doc.Pages;
      expect(colors(page)).toEqual(original);
      const untouched = other.ToImage();
      const placements = page.GetImagePlacements();
      expect(placements[index].kind).toBe(kind);
      placements[index].Hide();
      expect(() => placements[0].Hide()).toThrow(RangeError);
      expect(() => placements[index].Replace(png)).toThrow(RangeError);
      const [out, sibling] = Document.Open(doc.Save()).Pages;
      expect(out.GetImagePlacements()).toHaveLength(3);
      expect(colors(out)).toEqual(original.map((c, i) => i === index ? white : c));
      expect(sibling.ToImage()).toEqual(untouched);
      expect(new TextDecoder().decode(out.Contents)).toContain('% preserve this comment');
    });

    it(`replaces only the second ${kind} draw with ${scope} resources`, () => {
      const doc = Document.Open(buildPlacementEditPdf(scope));
      const [page, other] = doc.Pages;
      const untouched = other.ToImage();
      const before = page.GetImagePlacements();
      const bounds = before.map(p => p.bounds);
      before[index].Replace(index === 2 ? png : buildPngRgba());
      const [out, sibling] = Document.Open(doc.Save()).Pages;
      const after = out.GetImagePlacements();
      expect(after.map(p => p.bounds)).toEqual(bounds);
      expect(after[index].kind).toBe('xobject');
      expect(colors(out)).toEqual(original.map((c, i) => i === index ? (index === 2 ? red : pink) : c));
      expect(sibling.ToImage()).toEqual(untouched);
    });
  }
}

it('rejects a rebound image or identical new contents before allocating', () => {
  for (const change of ['image', 'form', 'contents']) {
    const doc = Document.Open(buildPlacementEditPdf('inherited'));
    const page = doc.Pages[0], target = page.GetImagePlacements()[2];
    const xobjects = doc.resolve(page.Resources?.get('XObject'));
    if (!isDict(xobjects)) throw new Error('missing resources');
    if (change === 'contents') {
      page.Dict.set('Contents', pageContentStreams(doc, page).map(s => doc.allocObject({ ...s })));
    } else {
      const key = change === 'image' ? 'Im' : 'Inner';
      const stream = doc.resolve(xobjects.get(key));
      if (!isStream(stream)) throw new Error('missing stream');
      xobjects.set(key, doc.allocObject({ ...stream }));
    }
    const before = doc.Save(), count = [...doc.objectEntries()].length;
    expect(() => target.Replace(buildPngRgba())).toThrow(RangeError);
    expect([...doc.objectEntries()]).toHaveLength(count);
    expect(doc.Save()).toEqual(before);
  }
});

it('keeps targeting private and checks the live page after reading replacement options', () => {
  const doc = Document.Open(buildPlacementEditPdf());
  const [first, second] = doc.Pages[0].GetImagePlacements();
  first.bounds = second.bounds;
  expect(() => first.Hide.call({ ...first })).toThrow(RangeError);
  expect(() => second.Replace(png, { get page() { first.Hide(); return 0; } })).toThrow(RangeError);
  expect(colors(doc.Pages[0])).toEqual([white, green, blue, green]);
});

it('rejects changed source bytes even if an identical draw remains at the same index', () => {
  const doc = Document.Open(buildPlacementEditPdf());
  const page = doc.Pages[0], target = page.GetImagePlacements()[2];
  const bytes = pageContentStreams(doc, page)[0].raw;
  bytes[bytes.lastIndexOf(48)] = 49;
  expect(() => target.Hide()).toThrow(RangeError);
});

it('preserves layer membership and leaves an unresolved resource name unbound', () => {
  const doc = Document.Open(buildPlacementEditPdf());
  const page = doc.Pages[0];
  const layer = doc.OptionalContent.AddLayer('Photo');
  page.Images.find(img => img.Name === 'Im')!.Dict.set('OC', layer.Ref);
  const raw = new TextEncoder().encode('q /PathEdit0 Do 1 0 0 1 0 0 cm');
  const head = doc.allocObject({ kind: 'stream', dict: new Map(), raw });
  const contents = doc.resolve(page.Dict.get('Contents'));
  if (!Array.isArray(contents)) throw new Error('missing contents');
  page.Dict.set('Contents', [head, contents[1]]);
  page.GetImagePlacements()[2].Replace(png);
  const images = page.Images.filter(img => img.Dict.has('OC'));
  expect(images).toHaveLength(2);
  for (const img of images) expect(img.Dict.get('OC')).toEqual(layer.Ref);
  expect(Document.Open(doc.Save()).Pages[0].GetImagePlacements()).toHaveLength(4);
});

it('follows a reordered page and rejects a handle when its page leaves the document', () => {
  const doc = Document.Open(buildPlacementEditPdf());
  const target = doc.Pages[0].GetImagePlacements()[0];
  const removed = doc.Pages[1].GetImagePlacements()[1];
  doc.Reorder([1, 1]);
  expect(() => removed.Hide()).toThrow(RangeError);
  doc.Reorder([2, 1]);
  target.Replace(png);
  const [copy, edited] = Document.Open(doc.Save()).Pages;
  expect(colors(copy)).toEqual(original);
  expect(colors(edited)).toEqual([red, green, blue, green]);
});

it('rejects a changed Form transform and leaves its image intact', () => {
  const doc = Document.Open(buildPlacementEditPdf('own'));
  const page = doc.Pages[0], target = page.GetImagePlacements()[2];
  const xobjects = doc.resolve(page.Resources?.get('XObject'));
  const outer = isDict(xobjects) && doc.resolve(xobjects.get('Outer'));
  if (!outer || !isStream(outer)) throw new Error('missing form');
  outer.dict.set('Matrix', [1, 0, 0, 1, 1, 0]);
  expect(() => target.Hide()).toThrow(RangeError);
  expect(page.GetImagePlacements()).toHaveLength(4);
});

it('rejects a changed Form filter even when raw bytes and the first visible op match', () => {
  const doc = Document.Open(buildPlacementEditPdf('inherited'));
  const page = doc.Pages[0], objects = doc.resolve(page.Resources?.get('XObject'));
  if (!isDict(objects)) throw new Error('missing resources');
  const form = doc.resolve(objects.get('Inner'));
  if (!isStream(form)) throw new Error('missing form');
  // The byte for '%' starts a 38-byte RunLength literal. With no filter it
  // comments out the first draw and the second draw takes its operator index.
  const raw = Buffer.concat([Buffer.from('%' + '/Im Do\n/Im Do\n%'.padEnd(38)), Buffer.of(128)]);
  const dict = new Map(form.dict);
  dict.set('Filter', name('RunLengthDecode'));
  objects.set('Inner', doc.allocObject({ kind: 'stream', dict, raw }));
  const draws = page.GetImagePlacements();
  expect(draws).toHaveLength(4);
  dict.delete('Filter');
  expect(page.GetImagePlacements()).toHaveLength(2);
  expect(() => draws[0].Hide()).toThrow(RangeError);
  expect(page.GetImagePlacements()).toHaveLength(2);
});

it('rejects bad input and unsupported Form copies without publishing any changes', () => {
  const doc = Document.Open(buildPlacementEditPdf('tagged'));
  const target = doc.Pages[0].GetImagePlacements()[1];
  const before = doc.Save(), count = [...doc.objectEntries()].length;
  expect(() => target.Replace(new Uint8Array())).toThrow(UnsupportedFeatureError);
  expect(() => target.Replace(png, { page: 1 })).toThrow(UnsupportedFeatureError);
  expect(() => target.Replace(buildPngRgba())).toThrow(UnsupportedFeatureError);
  expect(() => target.Hide()).toThrow(UnsupportedFeatureError);
  expect([...doc.objectEntries()]).toHaveLength(count);
  expect(doc.Save()).toEqual(before);
});

it('keeps deep placements measurable and refuses edits beyond the Form editor depth', () => {
  const doc = Document.Open(buildImagePlacementPdf(undefined, 8));
  const before = doc.Save();
  expect(() => doc.Pages[1].GetImagePlacements()[0].Hide()).toThrow(UnsupportedFeatureError);
  expect(doc.Save()).toEqual(before);
});

it('keeps the image stamp ID and tag available for removal after replacement', () => {
  const doc = Document.New(PageFormat.custom(80, 20));
  const page = doc.Pages[0];
  const tag = doc.CreateStructTree().Append('Figure');
  page.AddImage(png, [0, 0, 20, 20], { stampId: 'logo', tag });
  page.GetImagePlacements()[0].Replace(buildPngRgba());
  const saved = Document.Open(doc.Save());
  const out = saved.Pages[0];
  expect(colors(out)[0]).toEqual(pink);
  expect(out.GetContentStamps()).toEqual([{ kind: 'image', id: 'logo' }]);
  expect(out.RemoveContentStamps('logo')).toBe(1);
  expect(out.GetImagePlacements()).toHaveLength(0);
  expect(saved.GetStructTree()!.Children[0].ContentItems).toEqual([]);
});

it('keeps the enclosing page stamp removable after hiding one nested draw', () => {
  const doc = Document.New(PageFormat.custom(80, 20));
  const page = doc.Pages[0];
  page.StampWith(Document.Open(buildPlacementEditPdf()).Pages[0], { stampId: 7 });
  page.GetImagePlacements()[1].Hide();
  const [out] = Document.Open(doc.Save()).Pages;
  expect(out.GetImagePlacements()).toHaveLength(3);
  expect(out.GetContentStamps()).toEqual([{ kind: 'page', id: 7 }]);
  expect(out.RemoveContentStamps(7)).toBe(1);
  expect(out.GetImagePlacements()).toHaveLength(0);
});
