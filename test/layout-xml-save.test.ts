import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Document, LoadLimits, PageFormat, PdfParseError, ResourceLimitError, UnsupportedFeatureError } from '../src/index.js';
import { parseXml } from '../src/xml.js';
import { buildLayoutXml } from './helpers/build-layout-xml.js';
import { solidPng } from './helpers/solid-png.js';

const logo = solidPng(6, 2, [0, 0, 255]);
const template = (body: string) => '<Document><Page>' + body + '</Page></Document>';

it('combines authored layout and application XSLT output with independent page defaults', () => {
  const doc = buildLayoutXml();
  expect(doc.Pages[1].GetText()).toMatch(/Order 72\s+Tools & parts/);
  const bytes = doc.SaveXml();
  const root = parseXml(bytes, undefined, { completeDocument: true });
  expect(root.attrs.get('RoundTrip')).toBe('true');
  expect(root.children.map(n => n.name)).toEqual(['Page', 'Page']);
  expect(Buffer.from(bytes).toString()).not.toContain('<order');
  const [first, second] = Document.New().BindXml(bytes, {
    resolveImage: file => file === 'img/a&b.png' ? logo : undefined,
  });
  expect(first.MediaBox).toEqual([0, 0, 432.5, 288]);
  expect(second.MediaBox).toEqual([0, 0, 350, 410]);
  const runs = first.GetTextFragments();
  expect(runs[0].quad[0]).toBeCloseTo(43.05);
  expect(runs[0].quad[3]).toBeCloseTo(270);
  expect(runs.find(r => r.text === '<total>')).toMatchObject({ fontName: 'Courier-Bold', fontSize: 13 });
  expect(first.GetText()).toMatch(/A & B\s+<total>\s+Sum\s+Fees/);
  expect(first.GetPaths().find(p => p.stroke?.rgb.join() === '255,0,0')).toBeDefined();
  // Even an empty cell inherits the page's font size for its line height.
  expect(first.GetImagePlacements()).toHaveLength(1);
  expect(first.GetImagePlacements()[0].bounds).toEqual([43.05, 158.6, 97.05, 170.6]);
  expect(second.GetText()).toMatch(/Order 72\s+Tools & parts/);
  expect(second.GetTextFragments()[0]).toMatchObject({ fontName: 'Helvetica', fontSize: 10 });
});

it('retains authored pages only, independent of pagination, PDF edits and mutable buffers', () => {
  const doc = Document.New(PageFormat.A4);
  expect(() => doc.SaveXml()).toThrow(UnsupportedFeatureError);
  const input = Buffer.from(template('<PageInfo Width="200" Height="100"><Margin Left="10" Right="10" Top="10" Bottom="10"/></PageInfo>' +
    '<TextFragment Text="Before"/><Graph Width="100" Height="75"><Circle Radius="5"/></Graph>'));
  expect(doc.BindXml(input)).toHaveLength(2);
  input.fill(0);
  doc.Pages[1].Graphics().rect(5, 5, 80, 80).stroke().apply();
  doc.AddPlainText('extra');
  doc.SaveXml().fill(0);
  const saved = doc.SaveXml();
  expect(parseXml(saved).children.filter(n => n.name === 'Page')).toHaveLength(1);
  const pages = Document.New().BindXml(saved);
  expect(pages).toHaveLength(2);
  expect(pages[0].GetText()).toContain('Before');
  expect(pages[0].GetPaths()).toHaveLength(0);
  expect(() => Document.Open(doc.Save()).SaveXml()).toThrow(UnsupportedFeatureError);
});

it('preserves expanded and literal tokens, independent heading counters and inline image data', () => {
  const doc = Document.New();
  const heading = '<Heading Level="1" IsAutoSequence="true"><TextSegment>Title</TextSegment></Heading>';
  doc.BindXml('<input/>', { transform: () => template(heading + '<TextFragment Text="A#$NLB"/>') });
  doc.BindXml('<Document RoundTrip="true"><Page>' + heading +
    '<TextFragment Text="ignore"><TextState><TextSegment>A#$NLB</TextSegment><TextSegment>!</TextSegment></TextState></TextFragment>' +
    '<Image FixHeight="12"><Data>' + Buffer.from(logo).toString('base64') + '</Data></Image></Page></Document>');
  const [a, b] = Document.New().BindXml(doc.SaveXml());
  expect(a.GetText()).toMatch(/1\s+Title\s+A\s+B/);
  expect(b.GetText()).toMatch(/1\s+Title\s+A#\$NLB!/);
  expect(b.GetText()).not.toContain('ignore');
  expect(b.GetImagePlacements()).toHaveLength(1);
});

it('escapes normalized attribute whitespace and carriage returns for a second XML reader', () => {
  const doc = Document.New();
  const file = 'a\t"b"\nc\r&.png';
  doc.BindXml(template('<Image File="a&#9;&quot;b&quot;&#10;c&#13;&amp;.png"/>' +
    '<TextFragment><TextSegment>A&#13;B</TextSegment></TextFragment>'), { resolveImage: () => logo });
  const page = parseXml(doc.SaveXml(), undefined, { normalize: true }).children[0];
  expect(page.children.find(n => n.name === 'Image')?.attrs.get('File')).toBe(file);
  const fragment = page.children.find(n => n.name === 'TextFragment')!;
  expect(fragment.children.flatMap(n => n.children).map(n => n.text)).toEqual(['A\rB']);
});

it('rebinds the .NET fixture without duplicating text or losing spans and graphics', () => {
  const doc = Document.New();
  doc.BindXml(readFileSync(new URL('./fixtures/layout-xml/layout.xml', import.meta.url)), { resolveImage: () => logo });
  const [page, blank] = Document.New().BindXml(doc.SaveXml(), { resolveImage: () => logo });
  expect(page.GetText().match(/Parts & costs/g)).toHaveLength(1);
  expect(page.GetPaths().filter(p => p.stroke && !p.fill).map(p => p.bbox)).toEqual(
    doc.Pages[0].GetPaths().filter(p => p.stroke && !p.fill).map(p => p.bbox));
  expect(page.GetPaths().some(p => p.fill?.rgb.join() === '255,0,0')).toBe(true);
  expect(blank.MediaBox).toEqual([0, 0, 500, 300]);
});

it('bounds source before calling the transform and validates its output before committing', () => {
  const doc = Document.New();
  doc.BindXml(template('<TextFragment Text="good"/>'));
  const before = doc.SaveXml();
  const limits = LoadLimits.defaults.with({ maxDecodedStreamBytes: 64 });
  const fail = () => { throw new Error('transform failed'); };
  for (const xml of ['<x>' + 'é'.repeat(30) + '</x>', new Uint8Array(65)])
    expect(() => doc.BindXml(xml, { limits, transform: fail })).toThrow(ResourceLimitError);
  for (const xml of ['<!DOCTYPE x><x/>', new Uint8Array([0xff])])
    expect(() => doc.BindXml(xml, { transform: fail })).toThrow(PdfParseError);
  expect(() => doc.BindXml('<x/>', { transform: fail })).toThrow('transform failed');
  for (const output of [template(' '.repeat(65)), new Uint8Array(65)])
    expect(() => doc.BindXml('<x/>', { limits, transform: () => output })).toThrow(ResourceLimitError);
  expect(() => doc.BindXml('<x/>', { transform: () => '<!DOCTYPE x><Document/>' })).toThrow(PdfParseError);
  expect(() => doc.BindXml('<x/>', { transform: () => template('</Page><Page><Image File="missing"/>') }))
    .toThrow(UnsupportedFeatureError);
  expect(doc.SaveXml()).toEqual(before);
  expect(doc.Pages).toHaveLength(1);
});
