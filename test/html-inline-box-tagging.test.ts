import { describe, expect, it } from 'vitest';
import { parseContentStream } from '../src/content.js';
import { Document, LinkAnnotation } from '../src/index.js';

describe('HTML inline boxes in table cells', () => {
  it('saves text when an inline box is the sole content of a cell', () => {
    const doc = Document.New();
    doc.AddHtml('<table><tr><td><span style="display:inline-flex">Bravo</span></td></tr></table>');

    const [page] = Document.Open(doc.Save()).Pages;
    expect(page.GetTextFragments().map(part => part.text)).toEqual(['Bravo']);
    const operators = parseContentStream(page.Contents).map(op => op.operator);
    expect(operators.indexOf('Tf')).toBeLessThan(operators.indexOf('TJ'));
  });

  it('reads the text and links in order around an inline box in a tagged cell', () => {
    const doc = Document.New();
    doc.AddHtml('<table><tr><td>Alpha <span style="display:inline-flex">'
      + '<a href="https://example.test/inner">Bravo</a></span> Charlie</td></tr></table>', { tagged: true });
    const saved = Document.Open(doc.Save());

    expect(saved.GetStructTree()!.GetText().trim().split(/\s+/)).toEqual(['Alpha', 'Bravo', 'Charlie']);
    expect(saved.ToHtml({ fragment: true })).toMatch(/Alpha.*Bravo.*Charlie/s);
    const links = saved.Pages[0].Annotations.filter(a => a instanceof LinkAnnotation);
    expect(links.map(a => a.Action)).toEqual([{ type: 'uri', uri: 'https://example.test/inner' }]);
  });
});
