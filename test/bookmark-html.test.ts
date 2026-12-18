import { describe, expect, it } from 'vitest';
import { Document, parseHtml, type HtmlElement, type HtmlNode } from '../src/index.js';
import { name, type PdfDict, type PdfObject } from '../src/types.js';

function elements(node: HtmlNode, tag: string): HtmlElement[] {
  const found = node.kind === 'element' && node.name === tag ? [node] : [];
  return 'children' in node ? found.concat(node.children.flatMap(child => elements(child, tag))) : found;
}

function text(node: HtmlNode): string {
  if (node.kind === 'text') return node.data;
  return 'children' in node ? node.children.map(text).join('') : '';
}

const pdfHref = 'manual.pdf';

describe('standalone bookmark HTML', () => {
  it('keeps the outline hierarchy, escapes titles and encodes the named fragment separately from the PDF URL', () => {
    const doc = Document.New();
    doc.AddPage();
    doc.AddPage();
    const dest = 'A & B/#?=%章';
    const title = '</title><script>bad()</script>';
    const label = 'A <img src=x> & "B"';
    doc.SetNamedDestination(dest, { page: 2 });
    doc.SetOutlines([{ Title: label, Bold: true, Italic: true, Dest: { page: 1 }, Children: [
      { Title: '章', Dest: { name: dest } },
      { Title: 'Last', Action: { type: 'goto', page: 2 } },
    ] }, { Title: 'Heading' }]);
    const saved = Document.Open(doc.Save());
    const before = saved.Save();
    const { html, warnings } = saved.ExportBookmarkHtml({ pdfHref: '../My file.pdf?v=1&x=2', title });
    expect(warnings).toEqual([]);
    expect(html).toMatch(/^<!doctype html>/i);
    expect(html).toContain('v=1&amp;x=2#page=1');
    const tree = parseHtml(html);
    expect(text(elements(tree, 'title')[0])).toBe(title);
    expect(elements(tree, 'script')).toHaveLength(0);
    expect(elements(tree, 'img')).toHaveLength(0);
    const nav = elements(tree, 'nav')[0];
    const lists = elements(nav, 'ul');
    expect(lists).toHaveLength(2);
    expect(lists[1].parent).toBe(elements(lists[0], 'li')[0]);
    const links = elements(nav, 'a');
    expect(links.map(text)).toEqual([label, '章', 'Last']);
    expect(text(elements(links[0], 'strong')[0])).toBe(label);
    expect(text(elements(links[0], 'em')[0])).toBe(label);
    expect(links.map(a => a.attrs.get('href'))).toEqual([
      '../My%20file.pdf?v=1&x=2#page=1',
      '../My%20file.pdf?v=1&x=2#nameddest=A%20%26%20B%2F%23%3F%3D%25%E7%AB%A0',
      '../My%20file.pdf?v=1&x=2#page=2',
    ]);
    expect(text(nav)).toContain('Heading');
    expect(saved.Save()).toEqual(before);
  });

  it('requires opt-in for web actions and keeps blocked targets out of the HTML', () => {
    const doc = Document.New();
    doc.AddPage();
    const urls = ['https://example.org/?a=1&b=2', 'http://example.org/guide', 'JavaScript:alert(1)',
      'java\nscript:alert(2)', 'data:text/html,hi', 'file:///local', '//example.org/x', 'relative.html',
      'https://user:pass@example.org/', 'https://[bad', 'https:\\example.org'];
    doc.SetOutlines([{ Title: 'Links', Children: urls.map((uri, i) => ({
      Title: `Link <${i}>`, Action: { type: 'uri', uri },
    })) }]);
    const off = doc.ExportBookmarkHtml({ pdfHref });
    expect(off.warnings).toHaveLength(urls.length);
    expect(elements(parseHtml(off.html), 'a')).toHaveLength(0);
    for (const uri of urls) expect(off.html).not.toContain(uri);
    const secure = doc.ExportBookmarkHtml({ pdfHref, externalUris: 'https' });
    expect(elements(parseHtml(secure.html), 'a').map(a => a.attrs.get('href'))).toEqual([urls[0]]);
    const web = doc.ExportBookmarkHtml({ pdfHref, externalUris: 'http-https' });
    const tree = parseHtml(web.html);
    expect(elements(tree, 'a').map(a => a.attrs.get('href'))).toEqual(urls.slice(0, 2));
    expect(web.warnings.map(w => w.path)).toEqual(urls.slice(2).map((_, i) => [1, i + 3]));
    expect(web.warnings[0]).toMatchObject({ title: 'Link <2>', reason: expect.stringMatching(/URI/) });
    expect(text(elements(tree, 'nav')[0])).toContain('Link <2>');
    for (const uri of urls.slice(2)) expect(web.html).not.toContain(uri);
  });

  it('leaves missing, unsupported, chained and conflicting targets unlinked but keeps named GoTo actions', () => {
    const doc = Document.New();
    doc.AddPage();
    doc.SetNamedDestination('intro', { page: 1 });
    doc.SetOutlines([{ Title: 'Missing', Dest: { name: 'absent' } },
      { Title: 'Script', Action: { type: 'javascript', script: 'secret()' } },
      { Title: 'Chain', Action: { type: 'goto', page: 1 } },
      { Title: 'Both', Dest: { page: 1 } }, { Title: 'Named' }, { Title: 'Unknown' }]);
    const root = doc.resolve(doc.catalog().get('Outlines')) as PdfDict;
    const nodes: PdfDict[] = [];
    for (let item = doc.resolve(root.get('First')); item; item = doc.resolve((item as PdfDict).get('Next')))
      nodes.push(item as PdfDict);
    (doc.resolve(nodes[2].get('A')) as PdfDict).set('Next', nodes[1].get('A')!);
    nodes[3].set('A', nodes[1].get('A')!);
    nodes[4].set('A', new Map<string, PdfObject>([['S', name('GoTo')], ['D', name('intro')]]));
    nodes[5].set('A', new Map([['S', name('Vendor')]]));
    const { html, warnings } = doc.ExportBookmarkHtml({ pdfHref: 'https://example.org/doc.pdf' });
    expect(warnings.map(w => w.title)).toEqual(['Missing', 'Script', 'Chain', 'Both', 'Unknown']);
    expect(html).not.toContain('secret');
    const tree = parseHtml(html);
    expect(elements(tree, 'li').map(text)).toEqual(['Missing', 'Script', 'Chain', 'Both', 'Named', 'Unknown']);
    expect(elements(tree, 'a').map(a => a.attrs.get('href'))).toEqual(['https://example.org/doc.pdf#nameddest=intro']);
  });

  it('produces a standalone empty index and rejects unsafe PDF bases and unknown policies', () => {
    const doc = Document.New();
    const { html, warnings } = doc.ExportBookmarkHtml({ pdfHref });
    expect(html).toContain('This document has no bookmarks.');
    expect(warnings).toEqual([]);
    for (const bad of ['', '#old', 'doc.pdf#page=9', 'JavaScript:alert(1)', 'java\tscript:x',
      '//host/book.pdf', 'data:application/pdf,abc', 'file:///a', 'https://[bad', '\\\\host\\doc.pdf']) {
      expect(() => doc.ExportBookmarkHtml({ pdfHref: bad })).toThrow(TypeError);
    }
    expect(() => doc.ExportBookmarkHtml({ pdfHref, externalUris: 'all' as never })).toThrow(TypeError);
  });
});
