import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { name, type PdfObject } from '../src/types.js';
import { visitContent, type Rect } from '../src/text.js';
import { encodePng } from '../src/pngencode.js';
import { openZip } from '../src/zipread.js';
import { buildTextStatePdf } from './helpers/build-text-state-pdf.js';

const chart = '1 0 0 rg 20 30 25 40 re f 47 30 25 55 re f 0 g';
const text = (x: number, y: number, s: string) => `BT /F1 8 Tf ${x} ${y} Td (${s}) Tj ET`;
const mark = (id: number, s: string) => `/Span <</MCID ${id}>> BDC ${s} EMC`;
function fixture(tagged: boolean, label = 'Peak') {
  const doc = Document.Open(buildTextStatePdf([
    mark(0, chart), mark(1, text(24, 45, label)), mark(2, text(120, 45, 'Body prose')),
    mark(3, text(20, 12, 'Figure caption')),
  ].join(' ')));
  if (tagged) {
    const tree = doc.CreateStructTree();
    const figure = tree.Append('Figure');
    figure.Alt = 'Bar chart';
    figure.SetLayoutAttributes({ bbox: [20, 30, 72, 85] });
    figure.Dict.set('Pg', doc.pageRef(1));
    figure.Dict.set('K', 0);
    for (const [id, el] of [tree.Append('Span'), tree.Append('P'), figure.Append('Caption')].entries()) {
      el.Dict.set('Pg', doc.pageRef(1));
      el.Dict.set('K', id + 1);
    }
  }
  doc.Pages[0].Rotate = 90;
  return Document.Open(doc.Save());
}

for (const tagged of [false, true]) {
  it(`exports a rotated ${tagged ? 'tagged' : 'untagged'} plot once with editable neighboring text`, () => {
    const doc = fixture(tagged);
    const html = doc.Pages[0].ToHtml();
    const md = doc.ToMarkdownAssets({ images: 'external' });
    expect(md.images).toHaveLength(1);
    const png = Buffer.from(md.images[0].bytes);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([110, 104]);
    expect(html).toContain(png.toString('base64'));
    expect(md.markdown).toContain(md.images[0].path);
    expect(doc.ToMarkdown()).toContain(png.toString('base64'));
    const bundle = doc.ToHtmlBundle();
    const bundled = Buffer.from(bundle.files.get('index.html')!).toString();
    const path = /<img src="([^"]+)"/.exec(bundled)?.[1];
    expect(Buffer.from(bundle.files.get(path!)!)).toEqual(png);
    const zip = openZip(doc.ToDocx());
    expect(Buffer.from(zip.read('word/media/image1.png'))).toEqual(png);
    const xml = Buffer.from(zip.read('word/document.xml')).toString();
    expect(xml).toContain('<wp:extent cx="698500" cy="660400"/>');
    for (const output of [html, md.markdown, bundled, xml]) {
      expect(output.match(/Body prose/g)).toHaveLength(1);
      expect(output.match(/Figure caption/g)).toHaveLength(1);
      expect(output).not.toContain('Peak');
      if (tagged) expect(output).toContain('Bar chart');
    }
    const withoutLabel = fixture(tagged, '').ToMarkdownAssets({ images: 'external' });
    expect(Buffer.from(withoutLabel.images[0].bytes)).not.toEqual(png);
  });
}

it('reopens exports with a plot inside a tagged paragraph', () => {
  const doc = Document.Open(buildTextStatePdf(mark(0, chart) + mark(1, text(120, 45, 'Body prose'))));
  const paragraph = doc.CreateStructTree().Append('P');
  paragraph.Dict.set('Pg', doc.pageRef(1));
  paragraph.Dict.set('K', 1);
  const plot = paragraph.Append('Figure');
  plot.Dict.set('Pg', doc.pageRef(1));
  plot.Dict.set('K', 0);
  plot.Alt = 'Bars';
  const original = Document.Open(doc.Save());
  const html = Document.New(), markdown = Document.New(), word = Document.New();
  html.AddHtml(original.ToHtml());
  markdown.AddMarkdown(original.ToMarkdown());
  word.AddDocx(original.ToDocx());
  for (const [format, exported] of Object.entries({ html, markdown, word })) {
    const reopened = Document.Open(exported.Save());
    expect(reopened.Pages.flatMap(p => p.Images), format).toHaveLength(1);
    expect(reopened.Pages.map(p => p.GetText()).join('').match(/Body prose/g)).toHaveLength(1);
  }
  expect(original.ToHtml({ mode: 'fixed' })).toContain('<svg');
});

it('places an inferred page before a later tagged page in all three exports', () => {
  const doc = Document.Open(buildTextStatePdf(chart));
  const other = Document.Open(buildTextStatePdf(mark(0, text(20, 200, 'Later page'))));
  doc.AddPage(other.Pages[0]);
  const p = doc.CreateStructTree().Append('P');
  p.Dict.set('Pg', doc.pageRef(2));
  p.Dict.set('K', 0);
  const reopened = Document.Open(doc.Save());
  const output = reopened.ToMarkdown();
  expect(output.indexOf('data:image/png')).toBeGreaterThan(-1);
  expect(output.indexOf('Later page')).toBeGreaterThan(output.indexOf('data:image/png'));
  const html = reopened.ToHtml();
  expect(html.indexOf('Later page')).toBeGreaterThan(html.indexOf('<img'));
  const xml = Buffer.from(openZip(reopened.ToDocx()).read('word/document.xml')).toString();
  expect(xml.indexOf('Later page')).toBeGreaterThan(xml.indexOf('<w:drawing>'));
});

it('keeps only the local portion of a multi-page Figure in each HTML bundle entry', () => {
  const doc = Document.Open(buildTextStatePdf(mark(0, chart)));
  doc.AddPage(Document.Open(buildTextStatePdf(mark(0, '0 1 0 rg 10 10 90 40 re f'))).Pages[0]);
  const fig = doc.CreateStructTree().Append('Figure');
  fig.Dict.set('K', [1, 2].map(n => new Map<string, PdfObject>([
    ['Type', name('MCR')], ['Pg', doc.pageRef(n)], ['MCID', 0],
  ])));
  const reopened = Document.Open(doc.Save());
  const bundle = reopened.ToHtmlBundle({ split: true });
  for (const path of bundle.entryPoints) {
    expect(Buffer.from(bundle.files.get(path)!).toString().match(/<img /g)).toHaveLength(1);
  }
  expect(reopened.ToMarkdownAssets({ images: 'external' }).images).toHaveLength(2);
});

it('preserves a caption beyond measured vector ink and suppresses a covered ActualText label', () => {
  const doc = fixture(true);
  const tree = doc.GetStructTree()!;
  const figure = tree.Children[0];
  figure.Dict.delete('A');
  tree.Children[1].ActualText = 'Accessible peak';
  const md = doc.ToMarkdownAssets({ images: 'external' });
  expect(md.markdown).toContain('Figure caption');
  expect(md.markdown).not.toContain('Accessible peak');
  expect(md.images).toHaveLength(1);
});

it('preserves a plot and editable text from a tagged table cell', () => {
  const doc = Document.Open(buildTextStatePdf(mark(0, chart) + mark(1, text(130, 45, 'Cell text'))));
  const cell = doc.CreateStructTree().Append('Table').Append('TR').Append('TD');
  cell.Dict.set('Pg', doc.pageRef(1));
  cell.Dict.set('K', 1);
  const figure = cell.Append('Figure');
  figure.Dict.set('Pg', doc.pageRef(1));
  figure.Dict.set('K', 0);
  const reopened = Document.Open(doc.Save());
  const md = reopened.ToMarkdownAssets({ images: 'external' });
  expect(md.images).toHaveLength(1);
  for (const output of [md.markdown, reopened.ToHtml(), Buffer.from(openZip(reopened.ToDocx()).read('word/document.xml')).toString()]) {
    expect(output.match(/Cell text/g)).toHaveLength(1);
  }
  expect(reopened.ToHtml()).toMatch(/<td[^>]*>[^]*?<img [^]*?<\/td>/);
});

it('recovers the physical plot dimensions when importing standalone Markdown', () => {
  const reopened = Document.New();
  reopened.AddMarkdown(fixture(false).ToMarkdown());
  const boxes: Rect[] = [];
  visitContent(reopened, reopened.Pages[0], { image: e => boxes.push(e.quad) });
  expect(boxes).toHaveLength(1);
  expect(boxes[0][2] - boxes[0][0]).toBeCloseTo(55, 1);
  expect(boxes[0][3] - boxes[0][1]).toBeCloseTo(52, 1);
});

it('keeps a tagged bitmap drawn outside the declared chart crop', () => {
  const doc = Document.Open(buildTextStatePdf(mark(0, chart)));
  const page = doc.Pages[0];
  const bitmap = encodePng(1, 1, new Uint8Array([0, 0, 255]), 'rgb');
  page.AddImage(bitmap, [100, 100, 115, 115]);
  const xobjects = doc.resolve(page.Resources!.get('XObject'));
  if (!(xobjects instanceof Map)) throw new Error('expected an image resource');
  const key = [...xobjects.keys()][0];
  const content = Buffer.from(mark(0, chart) + mark(1, `q 15 0 0 15 100 100 cm /${key} Do Q`));
  page.Dict.set('Contents', doc.allocObject({ kind: 'stream', dict: new Map(), raw: content }));
  const fig = doc.CreateStructTree().Append('Figure');
  fig.Dict.set('Pg', doc.pageRef(1));
  fig.Dict.set('K', [0, 1]);
  fig.SetLayoutAttributes({ bbox: [20, 30, 72, 85] });
  const md = Document.Open(doc.Save()).ToMarkdownAssets({ images: 'external' });
  expect(md.images).toHaveLength(2);
  expect(md.markdown.match(/!\[/g)).toHaveLength(2);
});

it('can cancel while measuring tagged extents before rendering the first crop', async () => {
  const doc = fixture(true), controller = new AbortController();
  const phases: (string | undefined)[] = [];
  const stop = new Error('stop measuring');
  const pending = doc.ToMarkdownAsync({ signal: controller.signal, onProgress: e => {
    phases.push(e.phase);
    if (e.phase === 'figureTags') controller.abort(stop);
  } });
  await expect(pending).rejects.toBe(stop);
  expect(phases).not.toContain('figures');
});
