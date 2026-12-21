import { describe, expect, it } from 'vitest';
import {
  Document, LoadLimits, PageFormat, ResourceLimitError, RichMediaAnnotation, UnsupportedFeatureError,
  type RichMediaOptions,
} from '../src/index.js';
import { name, type PdfArray, type PdfDict, type PdfStream } from '../src/types.js';
import { solidPng } from './helpers/solid-png.js';
import { decodePng } from './helpers/decode-png.js';

const fresh = () => Document.New(PageFormat.custom(200, 150));
const clip: RichMediaOptions = {
  rect: [40, 30, 160, 90], type: 'Video', name: 'tour.mp4', bytes: Uint8Array.of(1, 2, 3),
};
const player = { name: 'player.swf', bytes: Uint8Array.of(4, 5) };
const extra = { name: 'a.png', bytes: Uint8Array.of(6) };
const poster = solidPng(8, 8, [255, 0, 0], [0, 0, 255]);

function saved(opts: RichMediaOptions) {
  const source = fresh();
  source.Pages[0].AddRichMedia(opts);
  const doc = Document.Open(source.Save({ compressed: true }));
  const page = doc.Pages[0];
  const rich = page.Annotations[0] as RichMediaAnnotation;
  return { doc, page, rich };
}

function preview(doc: Document, rich: RichMediaAnnotation) {
  const ap = doc.resolve(rich.Dict.get('AP')) as PdfDict;
  expect(ap).toBeInstanceOf(Map);
  const form = doc.resolve(ap.get('N')) as PdfStream;
  expect(form.dict.get('Subtype')).toEqual(name('Form'));
  expect(form.dict.get('BBox')).toEqual([0, 0, 120, 60]);
  return doc.resolve(form.dict.get('Resources')) as PdfDict;
}

describe('passive RichMedia previews', () => {
  it.each([true, false])('places the normal appearance and flattens only its pixels (poster %s)', withPoster => {
    const { doc, page, rich } = saved({ ...clip, assets: [extra], activateOn: 'PO',
      poster: withPoster ? poster : undefined, player: withPoster ? player : undefined });
    const resources = preview(doc, rich);
    const image = doc.resolve(resources.get('XObject')) as PdfDict | null;
    expect(rich.Dict.has('A')).toBe(false);
    expect(rich.Dict.has('AA')).toBe(false);
    expect(rich.Content?.GetBytes()).toEqual(clip.bytes);
    expect(rich.Player?.GetBytes()).toEqual(withPoster ? player.bytes : undefined);
    expect(rich.Assets).toHaveLength(withPoster ? 3 : 2);
    const rendered = page.ToImage();
    const pixels = decodePng(rendered);
    expect(pixels.at(35, 85)).toEqual([255, 255, 255, 255]);
    expect(pixels.at(125, 125)).toEqual([255, 255, 255, 255]);
    if (withPoster) {
      const im = doc.resolve(image!.get('Im0')) as PdfStream;
      expect(im.dict.get('Subtype')).toEqual(name('Image'));
      expect(pixels.at(50, 70)).toEqual([255, 0, 0, 255]);
      expect(pixels.at(145, 110)).toEqual([0, 0, 255, 255]);
    } else {
      expect(image).toBeNull();
      expect(pixels.at(50, 70)[0]).toBe(255);
      expect(pixels.at(100, 90)[0]).toBeLessThan(230);
      expect(pixels.at(40, 90)[0]).toBeLessThan(200);
    }
    expect(doc.isModifiedInternal()).toBe(false);
    expect(page.FlattenAnnotations()).toBe(1);
    const bytes = doc.Save();
    const flat = Document.Open(bytes).Pages[0];
    expect(flat.Annotations).toHaveLength(0);
    expect(flat.ToImage()).toEqual(rendered);
    expect(Buffer.from(bytes).toString('latin1')).not.toMatch(/RichMedia|EmbeddedFile|player\.swf|tour\.mp4/);
  });

  it('renders and flattens without decoding either embedded stream or requiring a font', () => {
    const { doc, rich, page } = saved({ ...clip, player, poster, flashVars: 'src=tour.mp4&lang=en' });
    expect(rich.FlashVars).toBe('src=tour.mp4&lang=en');
    for (const asset of [rich.Player!, rich.Content!]) {
      const ef = doc.resolve(asset.Dict!.get('EF')) as PdfDict;
      const stream = doc.resolve(ef.get('F')) as PdfStream;
      stream.dict.set('Filter', name('Unreadable'));
      expect(() => asset.GetBytes()).toThrow();
    }
    const pixels = page.ToImage();
    expect(preview(doc, rich).has('Font')).toBe(false);
    expect(rich.Flatten()).toBe(true);
    expect(Document.Open(doc.Save()).Pages[0].ToImage()).toEqual(pixels);
  });

  it('keeps content and player references distinct across name sorting and activation edits', () => {
    const { doc, rich } = saved({ ...clip, type: 'Sound', name: 'song.mp3', player, assets: [extra] });
    expect(rich.Type).toBe('Sound');
    expect(rich.FlashVars).toBe('src=song.mp3');
    const assets = rich.Assets;
    expect(assets.map(a => a.Key)).toEqual(['a.png', 'player.swf', 'song.mp3']);
    expect(rich.Content?.Dict).toBe(assets[2].Dict);
    expect(rich.Player?.Dict).toBe(assets[1].Dict);
    const content = doc.resolve(rich.Dict.get('RichMediaContent')) as PdfDict;
    const config = doc.resolve((content.get('Configurations') as PdfArray)[0]) as PdfDict;
    const instance = doc.resolve((config.get('Instances') as PdfArray)[0]) as PdfDict;
    expect(instance.get('Subtype')).toEqual(name('Flash'));
    expect(doc.resolve(instance.get('Asset'))).toBe(assets[1].Dict);
    const params = doc.resolve(instance.get('Params')) as PdfDict;
    expect(params.get('Binding')).toEqual(name('Background'));
    rich.ActivateOn = 'PV';
    const again = Document.Open(doc.Save()).Pages[0].Annotations[0] as RichMediaAnnotation;
    expect(again.Content?.GetBytes()).toEqual(clip.bytes);
    expect(again.Player?.GetBytes()).toEqual(player.bytes);
    expect(again.ActivateOn).toBe('PV');

    for (const vars of ['src=%ZZ', 'src=player.swf', 'src=song.mp3&src=a.png', 'lang=en']) {
      params.set('FlashVars', { kind: 'string', bytes: Buffer.from(vars) });
      expect(rich.Content).toBeUndefined();
      expect(rich.Player?.Dict).toBe(assets[1].Dict);
    }
  });

  it('encodes the source key, keeps caller parameters and never guesses a missing source', () => {
    const { doc, rich } = saved({ ...clip, name: 'a & é.mp4', player, assets: [extra], flashVars: 'lang=en' });
    expect(rich.FlashVars).toBe('src=a%20%26%20%C3%A9.mp4&lang=en');
    expect(rich.Content?.FileName).toBe('a & é.mp4');
    const content = doc.resolve(rich.Dict.get('RichMediaContent')) as PdfDict;
    content.delete('Assets');
    expect(rich.Content).toBeUndefined();
    expect(rich.Player?.FileName).toBe('player.swf');
  });

  it('keeps ordinary Flash media and extra files on the direct asset path', () => {
    const { rich } = saved({ ...clip, type: 'Flash', assets: [player], flashVars: 'src=player.swf' });
    expect(rich.Player).toBeUndefined();
    expect(rich.Content?.FileName).toBe(clip.name);
    expect(rich.FlashVars).toBe('src=player.swf');
  });

  it('rejects invalid previews and player references before writing any objects', () => {
    const doc = Document.Open(fresh().Save(), { limits: LoadLimits.defaults.with({ maxImagePixels: 16 }) });
    const page = doc.Pages[0];
    const count = [...doc.objectEntries()].length;
    const add = (opts: Partial<RichMediaOptions>) => page.AddRichMedia({ ...clip, ...opts });
    expect(() => add({ player, assets: [player] })).toThrow(/duplicate/);
    expect(() => add({ player: clip })).toThrow(/duplicate/);
    expect(() => add({ player, flashVars: 'src=another.mp4' })).toThrow(/src/);
    expect(() => add({ player, type: '3D' })).toThrow(/player/);
    expect(() => add({ poster: Uint8Array.of(1) })).toThrow(UnsupportedFeatureError);
    expect(() => add({ poster })).toThrow(ResourceLimitError);
    expect(page.Annotations).toHaveLength(0);
    expect([...doc.objectEntries()]).toHaveLength(count);
    expect(doc.isModifiedInternal()).toBe(false);
  });
});
