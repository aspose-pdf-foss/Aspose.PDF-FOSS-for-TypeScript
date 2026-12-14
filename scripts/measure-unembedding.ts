// Standalone Windows experiment. See docs/superpowers/notes/2026-12-14-font-unembedding.md.
// Generates its own inputs. No caller PDF is accepted or modified.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Document } from '../src/document.js';
import { winAnsiEncodingNames } from '../src/encoding.js';
import { buildEmbeddedFont, flateStream } from '../src/fontembed.js';
import { PageFormat } from '../src/pageformat.js';
import { parseSfnt } from '../src/sfnt.js';
import { Type1Font } from '../src/type1.js';
import { isDict, isName, name, type PdfDict, type PdfObject } from '../src/types.js';
import { fontFileLengths } from '../test/helpers/build-type1.js';
import { measureDrift } from './unembed-drift.js';

const root = resolve('.tmp/jlcc4-viewer');
const load = createRequire(join(root, 'probe.cjs'));
const canvas = load('@napi-rs/canvas');
const pdfjs = await import(pathToFileURL(load.resolve('pdfjs-dist/legacy/build/pdf.mjs')).href);
const directory = mkdtempSync(join(root, 'run-'));
console.log(directory);
const width = 384, height = 96, cells = 8;
// Screening values for this study only. No optimizer option is enabled by them.
const screen = { edgePt: 0.5, linePt: 0.5, inkPct: 5 };
function withinScreen(m: ReturnType<typeof measureDrift>) {
  return m.blankCells === 0 && m.glyphEdgePt !== null && m.glyphEdgePt <= screen.edgePt
    && m.lineRightPt !== null && Math.abs(m.lineRightPt) <= screen.linePt && m.inkXorPct <= screen.inkPct;
}
const installed = join(process.env.SystemRoot!, 'Fonts');
const cases = [
  ['Helvetica', 'test/fixtures/fonts/NimbusSans-Regular.t1', 'standard'],
  ['Arial', join(installed, 'arial.ttf'), 'simple'],
  ['Times', join(installed, 'times.ttf'), 'simple'],
  ['Consolas', join(installed, 'consola.ttf'), 'simple'],
  ['Segoe-BI', join(installed, 'segoeuiz.ttf'), 'simple'],
  ['Liberation', 'fonts/LiberationSerif-Italic.ttf', 'simple'],
  ['Arial-CID', join(installed, 'arial.ttf'), 'cid'],
  ['Liberation-CID', 'fonts/LiberationSans-Regular.ttf', 'cid'],
] as const;
type Kind = typeof cases[number][2];
const dict = (values: Record<string, PdfObject>): PdfDict => new Map(Object.entries(values));
const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

function fixture(bytes: Uint8Array, kind: Kind) {
  const doc = Document.New(PageFormat.custom(width, height)), page = doc.Pages[0];
  doc.CreateStructTree(); // avoid the early Tagged return in ValidatePdfUa
  const cid = kind === 'cid';
  const sample = cid ? 'AéΩЖЯДπg' : 'AWim0g@7';
  const line = cid ? 'AV café Ωμέγα Привет 123' : 'AVATAR Wi1 minimum 012345';
  const sfnt = kind === 'standard' ? undefined : parseSfnt(bytes);
  const type1 = sfnt ? undefined : new Type1Font(bytes);
  const gid = (ch: string) => {
    const id = sfnt!.cmapLookup(ch.codePointAt(0)!);
    assert(id, 'Missing baseline character ' + ch);
    return id;
  };
  let font: PdfDict;
  if (cid) {
    const mapping = new Map(Array.from(sample + line, ch => [gid(ch), ch]));
    font = buildEmbeddedFont(sfnt!, new Set(mapping.keys()), o => doc.allocObject(o), mapping);
  } else {
    const em = (n: number) => Math.round(n * 1000 / (sfnt?.unitsPerEm ?? 1000));
    const widths = Array.from({ length: 95 }, (_, i) => sfnt
      ? em(sfnt.advanceWidth(gid(String.fromCharCode(i + 32))))
      : type1!.glyphWidth(type1!.gidForName(winAnsiEncodingNames[i + 32]!)!));
    const face = name(sfnt?.postScriptName ?? 'Helvetica');
    const descriptor = dict({
      Type: name('FontDescriptor'), FontName: face, Flags: (sfnt?.flags ?? 32) | (sfnt?.postScriptName === 'Consolas' ? 1 : 0),
      FontBBox: sfnt ? sfnt.bbox.map(em) : [-210, -299, 1032, 1075],
      ItalicAngle: sfnt?.italicAngle ?? 0, Ascent: em(sfnt?.ascent ?? 718), Descent: em(sfnt?.descent ?? -207),
      CapHeight: em(sfnt?.capHeight ?? 718), StemV: sfnt?.stemV ?? 80,
    });
    if (sfnt) descriptor.set('FontFile2', doc.allocObject(flateStream(bytes, { Length1: bytes.length })));
    else {
      const { l1, l2, l3 } = fontFileLengths(bytes);
      descriptor.set('FontFile', doc.allocObject(flateStream(bytes, { Length1: l1, Length2: l2, Length3: l3 })));
    }
    font = dict({ Type: name('Font'), Subtype: name(sfnt ? 'TrueType' : 'Type1'), BaseFont: face,
      Encoding: name('WinAnsiEncoding'), FirstChar: 32, LastChar: 126, Widths: widths,
      FontDescriptor: doc.allocObject(descriptor) });
  }
  page.Dict.set('Resources', dict({ Font: dict({ F: doc.allocObject(font) }) }));
  const show = (x: number, y: number, text: string) => {
    const hex = Array.from(text, ch => (cid ? gid(ch) : ch.charCodeAt(0)).toString(16).padStart(cid ? 4 : 2, '0')).join('');
    return `1 0 0 1 ${x} ${y} Tm <${hex}> Tj`;
  };
  const content = ['BT /F 24 Tf', ...Array.from(sample, (ch, i) => show(10 + i * width / cells, 62, ch)),
    '/F 18 Tf', show(10, 14, line), 'ET'].join('\n');
  page.Dict.set('Contents', doc.allocObject(flateStream(new TextEncoder().encode(content))));
  return doc.Save();
}

function inspect(doc: Document) {
  const resources = doc.resolve(doc.Pages[0].Resources!.get('Font'));
  assert(isDict(resources));
  const font = doc.resolve(resources.get('F'));
  assert(isDict(font));
  const descendants = doc.resolve(font.get('DescendantFonts'));
  const owner = Array.isArray(descendants) ? doc.resolve(descendants[0]) : font;
  assert(isDict(owner));
  const fd = doc.resolve(owner.get('FontDescriptor')), face = doc.resolve(font.get('BaseFont'));
  assert(isDict(fd) && isName(face));
  return { fd, face: face.name, widths: doc.resolve(owner.get('Widths') ?? owner.get('W')) };
}

function profiles(doc: Document) {
  assert(doc.GetStructTree());
  const hits: string[] = [];
  for (const level of ['1a', '1b', '2a', '2b', '2u', '3a', '3b', '3u', '4', '4e', '4f'] as const)
    if (doc.ValidatePdfA(level).Errors.some(e => e.rule === 'FontEmbedded')) hits.push('A-' + level);
  for (const level of ['1a:2001', '1a', '3:2002', '3', '4', '4p'] as const)
    if (doc.ValidatePdfX(level).Errors.some(e => e.rule === 'FontEmbedded')) hits.push('X-' + level);
  for (const part of [1, 2] as const)
    if (doc.ValidatePdfUa(part).Errors.some(e => e.rule === 'FontNotEmbedded')) hits.push('UA-' + part);
  return hits;
}

const pairs = cases.map(([id, path, kind]) => {
  const bytes = new Uint8Array(readFileSync(path)), before = fixture(bytes, kind);
  const baseline = Document.Open(before), copy = Document.Open(before);
  const report = copy.Optimize({ unembedStandard14: true, fonts: false, compress: false, dedup: false, dr: false });
  assert.equal(report.unembedded.length, kind === 'standard' ? 1 : 0);
  if (kind !== 'standard') assert(inspect(copy).fd.delete('FontFile2'));
  const after = copy.Save(), reopened = Document.Open(after);
  const { widths, face } = inspect(baseline);
  assert(widths);
  assert.deepEqual(inspect(reopened).widths, widths);
  const text = baseline.Pages[0].GetText();
  assert(text.trim().length > cells);
  assert.equal(reopened.Pages[0].GetText(), text);
  assert.deepEqual(profiles(baseline), []);
  writeFileSync(join(directory, id + '-before.pdf'), before);
  writeFileSync(join(directory, id + '-after.pdf'), after);
  return { id, kind, face, bytes, before, after, findings: profiles(reopened) };
});

// Identification metadata probes the optimizer guard. It does not convert
// the sample into a conforming document.
const guards = [
  { pdfaPart: 2 }, { pdfxVersion: 'PDF/X-4' }, { pdfuaPart: 1 }, { pdfuaPart: 2, pdfuaRev: 2024 },
].map(declaration => {
  const control = Document.Open(pairs[0].before);
  control.SetXmp(declaration);
  const doc = Document.Open(control.Save());
  const metadata = doc.GetXmp();
  for (const [k, value] of Object.entries(declaration)) assert.equal(metadata[k as keyof typeof metadata], value);
  const report = doc.Optimize({ unembedStandard14: true, fonts: false, compress: false, dedup: false, dr: false });
  const retained = inspect(Document.Open(doc.Save())).fd.has('FontFile');
  assert.equal(report.unembedded.length, retained ? 0 : 1);
  return { declaration, retained };
});

const windows = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-File',
  resolve('scripts/unembed-windows.ps1'), '-Directory', directory, '-Width', String(width * 4),
  '-Height', String(height * 4)], { encoding: 'utf8' }).trim();
// WinRT can apply desktop scaling. Match the actual PNG without resampling.
const scale = readFileSync(join(directory, 'Helvetica-before.pdf.png')).readUInt32BE(16) / width;
assert(Number.isInteger(scale) && scale > 0);
async function render(bytes: Uint8Array, path: string, original?: Uint8Array) {
  const ts = Document.Open(bytes).Pages[0].ToPixels({ scale });
  const exact = Document.Open(bytes);
  if (original) exact.SetFontSubstitutionHandler(() => original);
  const control = exact.Pages[0].ToPixels({ scale });
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: false, disableFontFace: true,
    standardFontDataUrl: join(root, 'node_modules', 'pdfjs-dist', 'standard_fonts') + '/' });
  const surface = canvas.createCanvas(width * scale, height * scale);
  const ctx = surface.getContext('2d');
  const pixels = () => ctx.getImageData(0, 0, width * scale, height * scale);
  try {
    const page = await (await task.promise).getPage(1);
    await page.render({ canvasContext: ctx, viewport: page.getViewport({ scale }) }).promise;
  } finally { await task.destroy(); }
  const js = pixels();
  const image = await canvas.loadImage(readFileSync(path + '.png'));
  assert.equal(image.width, width * scale); assert.equal(image.height, height * scale);
  ctx.fillStyle = 'white'; ctx.fillRect(0, 0, image.width, image.height); ctx.drawImage(image, 0, 0);
  return { ts, control, js, win: pixels() };
}

const results = [];
for (const { id, kind, face, bytes, before, after, findings } of pairs) {
  const a = await render(before, join(directory, id + '-before.pdf'));
  const b = await render(after, join(directory, id + '-after.pdf'), kind === 'standard' ? undefined : bytes);
  const measurements = Object.fromEntries((['ts', 'control', 'js', 'win'] as const)
    .map(key => [key, measureDrift(a[key], b[key], cells, scale)]));
  const passes = ['ts', 'js', 'win'].every(key => withinScreen(measurements[key]));
  results.push({ id, face, sha256: hash(bytes), saved: before.length - after.length, findings, measurements, passes });
  console.log(id, findings.length, 'embedding findings, passes visual screen:', passes);
}
writeFileSync(join(directory, 'results.json'), JSON.stringify({ windows, scale, screen, guards, node: process.version,
  pdfjs: pdfjs.version, canvas: load('@napi-rs/canvas/package.json').version, results }, null, 2) + '\n');
