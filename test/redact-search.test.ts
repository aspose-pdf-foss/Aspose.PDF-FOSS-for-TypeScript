import { describe, it, expect } from 'vitest';
import { Document } from '../src/document.js';
import { buildMultiStreamPage } from './helpers/build-edit-pdf.js';

/** Full latin1 text of the page's /Contents (fixtures are single-stream here). */
function contentText(doc: Document, pageIndex = 0): string {
  return new TextDecoder('latin1').decode(doc.Pages[pageIndex].Contents);
}

describe('redaction matches without glyph rectangles (g0rl)', () => {
  // Layout inserts both separators in "Case 1234\nKeep". Neither occurs
  // inside a PDF text string. A second page has just the lookahead target.
  function cases() {
    const doc = Document.Open(buildMultiStreamPage([
      'BT /F1 10 Tf 50 150 Td (Case) Tj 60 0 Td (1234) Tj 0 -50 Td (Keep) Tj ET',
    ]));
    doc.AddPage(Document.Open(buildMultiStreamPage(['BT /F1 10 Tf 50 100 Td (Case) Tj ET'])).Pages[0]);
    doc.SetMetadata({ author: 'Alice' });
    doc.SetXmp({ title: 'Dispatch' });
    return Document.Open(doc.Save());
  }

  for (const scope of ['page', 'document'] as const) {
    for (const [label, find] of [
      ['a lookahead', /(?=Case)/], ['an inferred space', ' '], ['a line break', '\n'],
    ] as const) {
      it(scope + '.RedactText leaves content and metadata intact for ' + label, () => {
        const doc = cases();
        const page = doc.Pages[0];
        expect(page.Search(find)).toMatchObject([{ hits: [], quads: [] }]);
        const before = page.Contents;
        const target = scope === 'page' ? page : doc;
        expect(target.RedactText(find, { scrubMetadata: true })).toBe(0);
        const saved = Document.Open(doc.Save({ incremental: true }));
        expect(saved.Pages[0].Contents).toEqual(before);
        expect(saved.Pages[0].GetText()).toBe('Case 1234\nKeep');
        expect(saved.Pages[1].GetText()).toBe('Case');
        expect(saved.GetMetadata().author).toBe('Alice');
        expect(saved.GetXmp().title).toBe('Dispatch');
      });

      it(scope + '.MarkRedactText skips ' + label + ' without adding marks', () => {
        const doc = cases();
        const target = scope === 'page' ? doc.Pages[0] : doc;
        expect(target.MarkRedactText(find)).toBe(0);
        expect(doc.Pages.flatMap(p => p.Annotations)).toEqual([]);
      });
    }
  }

  // A lookahead, an inferred space and one two-line match on page one.
  const mixed = /(?=Case)| |1234\nKeep/;
  it('counts one multiline match and edits only its page in a mixed search', () => {
    const doc = cases();
    expect(doc.Pages[0].Search(mixed).map(m => m.quads.length)).toEqual([0, 0, 2]);
    expect(doc.RedactText(mixed, { scrubMetadata: true })).toBe(1);
    const saved = Document.Open(doc.Save());
    expect(saved.Pages.map(p => p.GetText())).toEqual(['Case', 'Case']);
    expect(contentText(saved)).toContain('rg');
    expect(contentText(saved, 1)).not.toContain('rg');
    expect(saved.GetMetadata().author).toBeUndefined();
    expect(saved.GetXmp().title).toBeUndefined();
  });

  it('marks the two lines together and skips empty matches across pages', () => {
    const doc = cases();
    expect(doc.MarkRedactText(mixed)).toBe(1);
    const saved = Document.Open(doc.Save());
    expect(saved.Pages.map(p => p.Annotations.length)).toEqual([1, 0]);
    expect(saved.Pages[0].Annotations[0].Dict.get('QuadPoints')).toHaveLength(16);
    expect(saved.Pages[0].GetText()).toBe('Case 1234\nKeep');
  });

  it('still counts an explicitly drawn space', () => {
    const doc = Document.Open(buildMultiStreamPage(['BT /F1 10 Tf 50 150 Td (A B) Tj ET']));
    expect(doc.Pages[0].RedactText(' ')).toBe(1);
    expect(contentText(Document.Open(doc.Save()))).toContain('rg');
  });
});

describe('page.RedactText', () => {
  it('redacts a literal match: removes the glyphs and paints a marker', () => {
    const doc = Document.Open(buildMultiStreamPage(['BT /F1 10 Tf 50 100 Td (TopSecret) Tj ET']));
    const n = doc.Pages[0].RedactText('Secret');
    expect(n).toBe(1);

    const re = Document.Open(doc.Save());
    expect(re.Pages[0].GetText()).not.toContain('Secret'); // glyphs gone
    expect(re.Pages[0].Search('Secret')).toHaveLength(0);
    expect(contentText(re)).toContain('rg');               // a marker fill was painted
  });

  it('redacts every RegExp occurrence and returns the count', () => {
    const doc = Document.Open(buildMultiStreamPage([
      'BT /F1 10 Tf 50 150 Td (id 111 here) Tj ET',
      'BT /F1 10 Tf 50 100 Td (id 222 here) Tj ET',
    ]));
    const n = doc.Pages[0].RedactText(/\d{3}/);
    expect(n).toBe(2);
    const re = Document.Open(doc.Save());
    expect(re.Pages[0].GetText()).not.toContain('111');
    expect(re.Pages[0].GetText()).not.toContain('222');
  });

  it('honors marker color and scrubMetadata', () => {
    const doc = Document.Open(buildMultiStreamPage(['BT /F1 10 Tf 50 100 Td (classified) Tj ET']));
    doc.SetMetadata({ author: 'Alice' });
    const n = doc.Pages[0].RedactText('classified', { color: [1, 0, 0], scrubMetadata: true });
    expect(n).toBe(1);

    const re = Document.Open(doc.Save());
    expect(contentText(re)).toContain('1 0 0 rg');         // red marker
    expect(re.GetMetadata().author).toBeUndefined();       // metadata scrubbed
  });

  it('no match is a no-op: returns 0 and leaves text + metadata intact', () => {
    const doc = Document.Open(buildMultiStreamPage(['BT /F1 10 Tf 50 100 Td (visible) Tj ET']));
    doc.SetMetadata({ author: 'Bob' });
    const n = doc.Pages[0].RedactText('absent', { scrubMetadata: true });
    expect(n).toBe(0);

    const re = Document.Open(doc.Save());
    expect(re.Pages[0].GetText()).toContain('visible');    // untouched
    expect(re.GetMetadata().author).toBe('Bob');           // not scrubbed on a no-op
  });
});

describe('doc.RedactText', () => {
  it('redacts across all pages and returns the total occurrences', () => {
    const src = buildMultiStreamPage(['BT /F1 10 Tf 50 100 Td (secret) Tj ET']);
    const doc = Document.Open(src);
    doc.AddPage(Document.Open(src).Pages[0]); // a second page with the same word
    expect(doc.Pages).toHaveLength(2);

    const total = doc.RedactText('secret');
    expect(total).toBe(2);
    const re = Document.Open(doc.Save());
    expect(re.Pages[0].GetText()).not.toContain('secret');
    expect(re.Pages[1].GetText()).not.toContain('secret');
  });
});
