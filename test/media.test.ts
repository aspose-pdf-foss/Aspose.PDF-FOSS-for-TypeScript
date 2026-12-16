import { describe, expect, it } from 'vitest';
import {
  Document, LoadLimits, MovieAnnotation, PdfParseError, ResourceLimitError, RichMediaAnnotation,
  ScreenAnnotation, SoundAnnotation,
} from '../src/index.js';
import { name, type PdfDict, type PdfStream } from '../src/types.js';
import { buildMediaTarget } from './helpers/build-annot-target.js';
import { buildClassicPdf } from './helpers/build-pdf.js';

const rect: [number, number, number, number] = [10, 10, 110, 60];
const samples = new Uint8Array([0, 254, 128, 13, 10, 0, 255, 1]);
const clip = { name: 'café.mp4', bytes: samples, mimeType: 'video/mp4' };
const blank = () => Document.Open(buildClassicPdf(1));
function media(doc: Document) {
  const annotations = doc.Pages[0].Annotations;
  expect(annotations.map(a => a.constructor)).toEqual([
    SoundAnnotation, MovieAnnotation, ScreenAnnotation, RichMediaAnnotation,
  ]);
  return annotations as [SoundAnnotation, MovieAnnotation, ScreenAnnotation, RichMediaAnnotation];
}

function authored() {
  const doc = blank();
  const page = doc.Pages[0];
  page.AddSound({ rect, bytes: samples, rate: 48000, channels: 2, bits: 16, encoding: 'Signed', icon: 'Mic' });
  page.AddMovie({ rect, ...clip, title: 'Film', aspect: [640, 480], rotate: 270, poster: true });
  page.AddScreen({ rect, ...clip, title: '映像', renditionName: 'Short film', contents: 'Caption' });
  page.AddRichMedia({ rect, ...clip, type: 'Video', activateOn: 'PV', deactivateOn: 'PC',
    assets: [{ name: 'Poster', bytes: Uint8Array.of(9, 8) }], flashVars: 'lang=en' });
  return doc;
}

describe('passive media annotations', () => {
  it('stores binary samples and embedded files, preserving the screen back-reference and primary rich asset', () => {
    const doc = Document.Open(authored().Save({ compressed: true }));
    const [sound, movie, screen, rich] = media(doc);
    expect(sound).toMatchObject({ Icon: 'Mic', Rate: 48000, Channels: 2, Bits: 16, Encoding: 'Signed' });
    expect(sound.GetBytes()).toEqual(samples);
    expect(movie).toMatchObject({ Title: 'Film', Aspect: [640, 480], Rotate: 270, Poster: true });
    expect(movie.File?.FileName).toBe(clip.name);
    expect(movie.File?.GetBytes()).toEqual(samples);
    expect(screen.Title).toBe('映像');
    expect(screen.Rendition).toMatchObject({ name: 'Short film', operation: 0, contentType: 'video/mp4' });
    expect(screen.Rendition?.asset?.GetBytes()).toEqual(samples);
    const action = doc.resolve(screen.Dict.get('A')) as PdfDict;
    expect(action.get('S')).toEqual(name('Rendition'));
    expect(doc.resolve(action.get('AN')) === screen.Dict).toBe(true);
    expect(rich.Assets.map(a => a.Key)).toEqual(['Poster', clip.name]);
    expect(rich.Assets[0].GetBytes()).toEqual(Uint8Array.of(9, 8));
    expect(rich.Content?.GetBytes()).toEqual(samples);
    expect(rich.Content?.MimeType).toBe('video/mp4');
    expect(rich).toMatchObject({ Type: 'Video', ActivateOn: 'PV', DeactivateOn: 'PC', FlashVars: 'lang=en' });
    expect(doc.GetAttachments()).toHaveLength(0);
    expect(doc.isModifiedInternal()).toBe(false);
  });

  it('reads independently constructed media and edits only the chosen settings', () => {
    const doc = Document.Open(buildMediaTarget());
    const [sound, movie, screen, rich] = media(doc);
    expect(sound).toMatchObject({ Icon: 'Speaker', Rate: 22050, Channels: 1, Bits: 8, Encoding: 'Raw' });
    expect(sound.GetBytes()).toEqual(Uint8Array.of(0, 255, 128));
    expect(movie.File).toMatchObject({ FileName: '../clip.mov', Embedded: false });
    expect(() => movie.File!.GetBytes()).toThrow(PdfParseError);
    expect(screen.Rendition).toMatchObject({ name: 'Short', operation: 4, contentType: 'audio/aac' });
    expect(rich.Assets.map(a => [a.Key, a.FileName])).toEqual([['a', 'poster.png'], ['b', 'audio.aac']]);
    expect(rich).toMatchObject({ Type: 'Sound', ActivateOn: 'PO', DeactivateOn: 'PI', FlashVars: 'foo=bar' });
    expect(Buffer.from(rich.Content!.GetBytes()).toString()).toBe('AUDIO');
    expect(doc.isModifiedInternal()).toBe(false);
    sound.Icon = 'Mic';
    movie.Rotate = 180;
    movie.Aspect = [320, 200];
    screen.Title = '音声';
    rich.ActivateOn = 'XA';
    expect(doc.isModifiedInternal()).toBe(true);
    const saved = Document.Open(doc.Save({ incremental: true }));
    const [s, m, sc, r] = media(saved);
    expect(s.Icon).toBe('Mic');
    expect(s.Dict.get('Private')).toBe(21);
    expect((saved.resolve(s.Dict.get('Sound')) as PdfStream).dict.get('Vendor')).toBe(22);
    expect(m).toMatchObject({ Rotate: 180, Aspect: [320, 200], Poster: true });
    expect((saved.resolve(m.Dict.get('Movie')) as PdfDict).get('Vendor')).toBe(23);
    expect(sc.Title).toBe('音声');
    expect(sc.Rendition?.dict.get('Vendor')).toBe(24);
    expect(r).toMatchObject({ ActivateOn: 'XA', DeactivateOn: 'PI' });
    const settings = saved.resolve(r.Dict.get('RichMediaSettings')) as PdfDict;
    expect(settings.get('Vendor')).toBe(25);
    expect(r.Content?.Dict?.get('Private')).toBe(26);
    expect((saved.resolve(settings.get('Activation')) as PdfDict).get('Vendor')).toBe(27);
    expect(Buffer.from(r.Content!.GetBytes()).toString()).toBe('AUDIO');
  });

  it('keeps external movie paths passive and copies caller and returned buffers', () => {
    const doc = blank();
    const page = doc.Pages[0];
    const bytes = Buffer.from([1, 2]);
    const sound = page.AddSound({ rect, bytes, rate: 8000 });
    page.AddMovie({ rect, name: '../資料.mov' });
    bytes.fill(0);
    sound.GetBytes().fill(0);
    const [s, m] = Document.Open(doc.Save()).Pages[0].Annotations as [SoundAnnotation, MovieAnnotation];
    expect(s.GetBytes()).toEqual(Uint8Array.of(1, 2));
    expect(m.File).toMatchObject({ FileName: '../資料.mov', Embedded: false });
  });

  it('advertises file and rich-media versions on incremental saves and isolates edits to shared settings', () => {
    const seed = blank();
    seed.setHeaderVersion('1.4');
    const doc = Document.Open(seed.Save());
    expect(doc.Version).toBe('1.4');
    const page = doc.Pages[0];
    page.AddScreen({ rect, ...clip });
    expect(Document.Open(doc.Save({ incremental: true })).Version).toBe('1.7');
    const first = page.AddRichMedia({ rect, ...clip, type: 'Video' });
    const second = page.AddRichMedia({ rect, ...clip, type: 'Video' });
    second.Dict.set('RichMediaSettings', first.Dict.get('RichMediaSettings')!);
    first.DeactivateOn = 'PI';
    const saved = Document.Open(doc.Save({ incremental: true }));
    expect(saved.Version).toBe('2.0');
    const [, a, b] = saved.Pages[0].Annotations as [ScreenAnnotation, RichMediaAnnotation, RichMediaAnnotation];
    expect([a.DeactivateOn, b.DeactivateOn]).toEqual(['PI', 'XD']);
    expect(a.Content?.GetBytes()).toEqual(samples);
  });

  it('leaves other action types opaque, handles absent streams and bounds decoding on demand', () => {
    const doc = Document.Open(buildMediaTarget(), { limits: LoadLimits.defaults.with({ maxDecodedStreamBytes: 2 }) });
    const [sound, , screen, rich] = media(doc);
    expect(sound.Rate).toBe(22050);
    expect(() => sound.GetBytes()).toThrow(ResourceLimitError);
    sound.Dict.delete('Sound');
    expect(() => sound.GetBytes()).toThrow(PdfParseError);
    (doc.resolve(screen.Dict.get('A')) as PdfDict).set('S', name('Other'));
    expect(screen.Rendition).toBeUndefined();
    rich.Dict.delete('RichMediaSettings');
    expect(rich.ActivateOn).toBe('XA');
    expect(rich.Content?.FileName).toBe('poster.png');
  });

  it('validates every asset and setting before installing anything', () => {
    const doc = blank();
    const page = doc.Pages[0];
    const count = [...doc.objectEntries()].length;
    expect(() => page.AddSound({ rect, bytes: samples, rate: 0 })).toThrow(/rate/);
    expect(() => page.AddSound({ rect, bytes: samples, rate: 8, channels: 1.5 })).toThrow(/channels/);
    expect(() => page.AddMovie({ rect, name: 'x', rotate: 45 })).toThrow(/rotate/);
    expect(() => page.AddMovie({ rect, name: 'x', aspect: [1, NaN] })).toThrow(/aspect/);
    expect(() => page.AddScreen({ rect, ...clip, mimeType: '' })).toThrow(/mimeType/);
    expect(() => page.AddRichMedia({ rect, ...clip, type: 'Sound', assets: [clip] })).toThrow(/duplicate/);
    expect(() => page.AddRichMedia({ rect, ...clip, type: 'Video', activateOn: 'bad' as never })).toThrow(/activateOn/);
    expect(page.Annotations).toHaveLength(0);
    expect([...doc.objectEntries()]).toHaveLength(count);
    expect(doc.isModifiedInternal()).toBe(false);
  });

  it('reports the exact subtypes and the rendition action under the relevant profiles', () => {
    const doc = Document.Open(authored().Save());
    const subtypes = (level: '2b' | '4e') => doc.ValidatePdfA(level).Errors
      .filter(e => e.rule === 'AnnotationSubtype').map(e => e.message.split('/')[1].split(' ')[0]);
    expect(subtypes('2b')).toEqual(['Sound', 'Movie', 'Screen', 'RichMedia']);
    expect(subtypes('4e')).toEqual(['Sound', 'Movie', 'Screen']);
    expect(doc.ValidatePdfA('4').Errors.some(e => e.rule === 'Actions' && e.message.includes('/Rendition'))).toBe(true);
    expect(doc.ValidatePdfX('4').Errors.filter(e => e.rule === 'Annotations')).toHaveLength(4);
    doc.CreateStructTree().Append('Document');
    const ua = doc.ValidatePdfUa(2).Errors.map(e => e.rule);
    expect(ua).toEqual(expect.arrayContaining(['SoundProhibited', 'MovieProhibited', 'RichMediaDescription']));
    expect(ua).not.toContain('ScreenDescription');
  });

  it('counts media as annotations, removes their payloads on full save and reports a retained screen action separately', () => {
    const doc = Document.Open(buildMediaTarget());
    expect(Buffer.from(doc.Save()).includes('AUDIO')).toBe(true);
    const report = doc.Sanitize();
    expect(report.annotations?.removed).toBe(4);
    expect(report.attachments?.embeddedFiles).toBe(0);
    expect(Buffer.from(doc.Save()).includes('AUDIO')).toBe(false);
    const keep = Document.Open(buildMediaTarget());
    const actions = keep.Sanitize({ annotations: false }).actions;
    expect(actions?.actions).toBe(1);
    const [, movie, screen, rich] = media(Document.Open(keep.Save()));
    expect((movie.Dict.get('A') as PdfDict).get('Mode')).toEqual(name('Repeat'));
    expect(screen.Rendition).toBeUndefined();
    expect(rich.Content?.FileName).toBe('audio.aac');
  });

  it('still removes an action disguised as movie activation settings', () => {
    const doc = Document.Open(buildMediaTarget());
    const movie = doc.Pages[0].Annotations[1];
    (movie.Dict.get('A') as PdfDict).set('S', name('JavaScript'));
    expect(doc.Sanitize({ annotations: false }).actions?.actions).toBe(2);
    expect(movie.Dict.has('A')).toBe(false);
  });
});
