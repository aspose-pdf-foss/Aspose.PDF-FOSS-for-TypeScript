import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { UnsupportedFeatureError } from '../src/errors.js';
import { name, type PdfDict } from '../src/types.js';
import { encodePdfText } from '../src/metadata.js';
import { parseXml } from '../src/xml.js';
import { buildNestedTablePdf } from './helpers/build-nested-table-pdf.js';
import { buildTaggedXmlPdf } from './helpers/build-tagged-xml-pdf.js';
import { buildTwoPageTablePdf } from './helpers/build-table-pdf.js';
import { ruledRows } from './helpers/build-autotag-tables.js';

const declaration = '<?xml version="1.0" encoding="utf-8"?>\r\n';

describe('Document.ToXml', () => {
  it('requires a structure tree and leaves an untagged document untouched', () => {
    const doc = Document.New();
    doc.AddPage().page.AddText('plain', 10, 10);
    expect(() => doc.ToXml()).toThrow(UnsupportedFeatureError);
    expect(doc.GetStructTree()).toBeNull();
  });

  it('distinguishes an empty tree from a missing one', () => {
    const doc = Document.New();
    doc.CreateStructTree();
    expect(doc.ToXml()).toBe(declaration + '<StructTreeRoot></StructTreeRoot>');
  });

  it('keeps unusual PDF names distinct and prevents a custom attribute from declaring a namespace', () => {
    const doc = Document.New();
    const p = doc.CreateStructTree().Append('P');
    p.Dict.set('S', name('1:custom'));
    const string = (s: string) => ({ kind: 'string' as const, bytes: encodePdfText(s) });
    const attrs: PdfDict = new Map([
      ['a b', string('A\tB\nC\rD\u0001')],
      ['a_x0020_b', string('literal')],
      ['_x0020 ', string('literal prefix')],
      [' x0020_', string('leading space')],
      ['xmlns', string('custom')],
    ]);
    p.Dict.set('A', attrs);
    const tree = parseXml(new TextEncoder().encode(doc.ToXml()), undefined, { completeDocument: true });
    const child = tree.children[0];
    expect(child.name).toBe('_x0031__x003A_custom');
    expect(child.attrs.get('a_x0020_b')).toBe('A\tB\nC\rD\uFFFD');
    expect(child.attrs.get('a_x005F_x0020_b')).toBe('literal');
    expect(child.attrs.get('_x005F_x0020_x0020_')).toBe('literal prefix');
    expect(child.attrs.get('_x0020_x0020_')).toBe('leading space');
    expect(child.attrs.get('_x0078_mlns')).toBe('custom');
  });

  it('emits custom roles, merged attributes and mixed text around a Form link in reading order', () => {
    const doc = Document.Open(buildTaggedXmlPdf());
    const expected = declaration + [
      '<StructTreeRoot>',
      '  <Intro BBox="0,-1.25,98.7654,100" Flag="true" Label="A &quot;&lt;&amp;&gt;&quot;" O="Layout" Unicode="Ω" Width="90">',
      '    Read &lt;',
      '    <Link>A &amp; B</Link>',
      '    &gt; now.',
      '  </Intro>',
      '  <Figure></Figure>',
      '</StructTreeRoot>',
    ].join('\r\n');
    expect(doc.ToXml()).toBe(expected);
    expect(Document.Open(doc.Save()).ToXml()).toBe(expected);
  });

  it('uses explicit mixed /K order when page text was drawn in a different order', () => {
    const doc = Document.Open(buildTaggedXmlPdf());
    const intro = doc.GetStructTree()!.Children[0];
    intro.Dict.set('K', [1, intro.Children[0].Ref!, 0]);
    expect(doc.ToXml()).toContain('    &gt; now.\r\n    <Link>A &amp; B</Link>\r\n    Read &lt;');
  });

  it('respects a link placed before a single separate mark even if the link was painted later', () => {
    const doc = Document.Open(buildTaggedXmlPdf());
    const intro = doc.GetStructTree()!.Children[0];
    intro.Dict.set('K', [intro.Children[0].Ref!, 0]);
    expect(doc.ToXml()).toContain('    <Link>A &amp; B</Link>\r\n    Read &lt;');
  });

  it('splits a single parent mark around two nested links', () => {
    const doc = Document.New();
    doc.AddMarkdown('A [one](https://e.com/1) B [two](https://e.com/2) C\n', { tagged: true, gfm: true });
    const xml = Document.Open(doc.Save()).ToXml();
    expect(xml.replace(/\s+/g, '')).toContain('A<Link>one</Link>B<Link>two</Link>C');
  });

  it('keeps a nested leading link ahead of the paragraph text', () => {
    const doc = Document.New();
    doc.AddMarkdown('[Docs](https://example.com) explain it.\n', { tagged: true, gfm: true });
    expect(doc.ToXml().replace(/\s+/g, '')).toContain('<Link>Docs</Link>explainit.');
  });

  it('preserves repeated spaces inside marked text and concatenates consecutive marks', () => {
    const doc = Document.New();
    const { page } = doc.AddPage();
    const tag = doc.CreateStructTree().Append('P');
    page.AddText('A   B', 50, 90, { tag });
    page.AddText('   ', 50, 70, { tag });
    page.AddText('C', 50, 50, { tag });
    expect(Document.Open(doc.Save()).ToXml()).toContain('<P>A   B   C</P>');
  });

  it('preserves both levels of nested tables and follows cell order even when G was painted after F', () => {
    const xml = Document.Open(buildNestedTablePdf()).ToXml();
    const tree = parseXml(new TextEncoder().encode(xml), undefined, { completeDocument: true });
    const outer = tree.children[0];
    const inner = outer.children[1].children[1].children[0];
    const deep = inner.children[1].children[0].children[0];
    expect([outer.name, inner.name, deep.name]).toEqual(['Table', 'Table', 'Table']);
    expect(deep.children[0].children[0].text).toBe('G');
    expect(xml.replace(/<[^>]*>|\s/g, '')).toBe('ABCDEGF');
  });

  it('exports one stitched table with its header attributes after saving and reopening', () => {
    const doc = Document.Open(buildTwoPageTablePdf(
      ruledRows(100, [['Item', 'Count'], ['Pens', '3']]),
      ruledRows(275, [['Item', 'Count'], ['Books', '6']])));
    doc.AutoTag();
    const xml = Document.Open(doc.Save()).ToXml();
    expect(xml.match(/<Table>/g)).toHaveLength(1);
    expect(xml.match(/<TH O="Table" Scope="Column">Item<\/TH>/g)).toHaveLength(1);
    expect(xml.replace(/<[^>]*>|\s/g, '')).toBe('ItemCountPens3Books6');
  });
});
