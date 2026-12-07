import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import type { OutlineItem } from '../src/outline.js';
import { buildOutlinePdf } from './helpers/build-outline-pdf.js';

const fixture = (file: string) => readFileSync(new URL(`./fixtures/java-bookmarks/${file}`, import.meta.url));
const target = (page: number) => ({ page, view: { type: 'XYZ' as const, left: null, top: null, zoom: 0 } });
const incoming: OutlineItem[] = [
  {
    Title: 'Café & <章> "A" \'B\'', Dest: target(3), Open: true,
    Children: [
      { Title: 'Contents', Open: true, Children: [{ Title: 'Repeat', Dest: target(1) }] },
      { Title: 'Repeat', Dest: target(2) },
    ],
  },
  { Title: 'Fin' },
];
const existing: OutlineItem = { Title: 'Already here', Dest: target(1) };

describe('pinned Java PdfBookmarkEditor interchange', () => {
  it('appends the five Java-exported bookmarks and preserves their targets after saving', () => {
    const doc = Document.Open(buildOutlinePdf());
    doc.SetOutlines([existing]);
    expect(doc.ImportJavaBookmarkXml(fixture('java-export.xml'))).toEqual({ imported: 5, losses: [] });
    expect(Document.Open(doc.Save()).GetOutlines()).toEqual([existing, ...incoming]);
  });

  it('emits the exact XML that the Java importer read into the recorded outline tree', () => {
    const doc = Document.Open(buildOutlinePdf());
    doc.SetOutlines(incoming);
    const { xml, losses } = doc.ExportJavaBookmarkXml();
    expect(losses).toEqual([]);
    expect(xml).toBe(fixture('java-export.xml').toString('utf8'));
    // Java observed these destinations and expansion states after importing the XML above.
    expect(fixture('java-import.tsv').toString('utf8').trimEnd().split('\n')).toEqual([
      '1\tAlready here\t1 XYZ NaN NaN 0.0\tleaf',
      '2\tCafé & <章> "A" \'B\'\t3 XYZ NaN NaN 0.0\topen',
      '2.1\tContents\tnone\topen',
      '2.1.1\tRepeat\t1 XYZ NaN NaN 0.0\tleaf',
      '2.2\tRepeat\t2 XYZ NaN NaN 0.0\tleaf',
      '3\tFin\tnone\tleaf',
    ]);
  });

  it('recovers the Java GoTo page and reports the URI action before importing', () => {
    const doc = Document.Open(buildOutlinePdf());
    doc.SetOutlines([existing]);
    const xml = fixture('java-actions.xml');
    const strict = doc.ImportJavaBookmarkXml(xml);
    expect(strict.imported).toBe(0);
    expect(strict.losses.map(({ path, title }) => [path, title])).toEqual([
      [[2], 'External action'],
    ]);
    expect(doc.GetOutlines()).toEqual([existing]);
    expect(doc.ImportJavaBookmarkXml(xml, { allowLoss: true })).toEqual({ imported: 2, losses: strict.losses });
    expect(doc.GetOutlines()).toEqual([existing, { Title: 'Local action', Dest: target(2) }, { Title: 'External action' }]);
  });
});
