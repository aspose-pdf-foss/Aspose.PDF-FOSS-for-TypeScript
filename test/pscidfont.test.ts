import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { PdfParseError, ResourceLimitError, UnsupportedFeatureError } from '../src/errors.js';
import { LoadLimits } from '../src/loadlimits.js';
import { parseSfnt } from '../src/sfnt.js';
import { assembleSfnt } from '../src/sfntwrite.js';
import { buildCmap, buildHead, buildHhea, buildHmtx, buildInkTtf, buildMaxp } from './helpers/build-sfnt.js';
import { psTextBytes, runPsText } from './helpers/ps-text.js';
import { decodePng } from './helpers/decode-png.js';

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');
const outline = (width: number) => hex(parseSfnt(buildInkTtf([0, 0, width, 0, width, 700, 0, 700])).glyphData(1));
const a = outline(200), b = outline(500);
function printer(mapping = '', glyphs = `1 <${a}> 2 <${b}>`, cmap = true, count = 3) {
  const maxp = buildMaxp(), hmtx = new Uint8Array(12 + (count - 3) * 2);
  new DataView(maxp.buffer).setUint16(4, count); hmtx.set(buildHmtx());
  const data = assembleSfnt(0x10000, [
    { tag: 'head', data: buildHead() }, { tag: 'maxp', data: maxp },
    { tag: 'hhea', data: buildHhea() }, { tag: 'hmtx', data: hmtx },
    { tag: 'glyx', data: new Uint8Array(0) }, { tag: 'locx', data: new Uint8Array(0) },
    ...(cmap ? [{ tag: 'cmap', data: buildCmap() }] : []),
  ]);
  return `<< /PageSize [60 40] >> setpagedevice
    /GD << ${glyphs} >> def
    /Printer << /CIDFontType 2 /CIDFontName /Printer /GlyphDirectory GD
      /sfnts [<${hex(data.subarray(0, 26))}ff> <${hex(data.subarray(26))}>] ${mapping}
    >> /CIDFont defineresource pop
    /Job /Identity-H [/Printer] composefont pop /Job 20 selectfont 5 10 moveto `;
}

describe('downloaded CID-keyed TrueType', () => {
  it('uses the mapped glyph for both advances and visible ink across a split CIDMap entry', () => {
    const source = printer('/GDBytes 2 /CIDMap [512 string <00> <020001>]') +
      '<01000101> stringwidth <01000101> show currentpoint';
    const { vm } = runPsText(source);
    expect(vm.number(3).value).toBeCloseTo(26);
    expect(vm.number(1).value).toBeCloseTo(31);
    const doc = Document.New();
    doc.AddPostScript(psTextBytes(source));
    const bytes = doc.Save();
    expect(Buffer.from(bytes).toString('latin1')).toContain('/CIDFontType2');
    const page = Document.Open(bytes).Pages[0]!;
    expect(page.GetText()).toContain('BA');
    const image = decodePng(page.ToImage());
    expect([6, 13, 17, 20, 25].map(x => image.at(x, 22)[0])).toEqual([0, 0, 255, 0, 255]);
  });

  it.each(['/CIDMap <000201>', '/CIDMap [0 2 1]'])('supports %s and a direct descendant', map => {
    const job = printer('/GDBytes 1 ' + map).replace('/Identity-H [/Printer]', '/Identity-H /CMap findresource [/Printer /CIDFont findresource]');
    const { vm } = runPsText(job + '<0001> stringwidth <0002> false charpath pathbbox');
    expect(vm.number(5).value).toBeCloseTo(14);
    expect(vm.number(1).value).toBeCloseTo(9);
  });

  it('accepts late glyphs and preserves earlier paint when the directory changes', () => {
    const doc = Document.New();
    doc.AddPostScript(psTextBytes(printer('', '', false) +
      `GD 1 <${a}> put <0001> show GD 2 <${b}> put <0002> show GD 1 <${b}> put <0001> show`));
    const page = Document.Open(doc.Save()).Pages[0]!;
    const image = decodePng(page.ToImage());
    expect([7, 12, 24, 38].map(x => image.at(x, 22)[0])).toEqual([0, 255, 0, 0]);
    expect(page.GetText()).not.toContain('AB');
  });

  it('keeps GIDs above 255 distinct from the low byte across save and restore', () => {
    const doc = Document.New();
    doc.AddPostScript(psTextBytes(printer('', `1 <${a}> 257 <${b}>`, false, 258) +
      `save GD 257 <${a}> put <0101> show restore 20 10 moveto <0101> show`));
    const image = decodePng(Document.Open(doc.Save()).Pages[0]!.ToImage());
    expect([6, 12, 21, 27].map(x => image.at(x, 22)[0])).toEqual([0, 255, 0, 0]);
  });

  it('also accepts complete sfnts and reports each two-byte code once to cshow', () => {
    const { vm } = runPsText(`/Job /Identity-H [<< /CIDFontType 2 /sfnts [<${hex(buildInkTtf())}>] >>]
      composefont 15 scalefont setfont { pop } <00010001> cshow`);
    expect(vm.stack.map(v => v.kind === 'integer' || v.kind === 'real' ? v.value : undefined)).toEqual([1, 15, 1, 15]);
  });

  it('recovers from invalid glyphs under stopped and rejects malformed jobs atomically', () => {
    const { vm } = runPsText(printer('', '1 <01>') +
      `{ <0001> show } stopped /failed exch def clear GD 1 <${a}> put <0001> show failed`);
    expect(vm.peek()).toMatchObject({ value: true });
    const doc = Document.New();
    for (const bad of [printer() + '<01> show', printer('/CIDMap <0000ffff>') + '<0001> show',
      printer().replace(/\/sfnts \[.*?\]/, '/sfnts [<00010000>]') + '<0001> show']) {
      expect(() => doc.AddPostScript(psTextBytes(bad))).toThrow(PdfParseError);
      expect(doc.Pages).toHaveLength(0);
    }
    expect(() => runPsText(printer().replace('Identity-H', 'Identity-V'))).toThrow(UnsupportedFeatureError);
  });

  it('charges expanded repeated outline bytes before assembly, even under stopped', () => {
    const job = printer('', '') + '/s 4096 string def GD 1 s put GD 2 s put { <0001> show } stopped';
    expect(() => runPsText(job, { limits: LoadLimits.defaults.with({ maxObjectBytes: 6000 }) }))
      .toThrow(expect.objectContaining({ name: ResourceLimitError.name, limit: 'maxObjectBytes', detail: 'downloaded TrueType font' }));
  });
});
