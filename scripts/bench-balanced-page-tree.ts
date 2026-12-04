// Run from the repository root with tsx. PDFINFO may name a Poppler pdfinfo executable.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { balancePageTree } from '../src/balancedpagetree.js';
import { Document } from '../src/document.js';
import { serializeDocument } from '../src/serializer.js';
import { isDict, type PdfObject } from '../src/types.js';
import { buildManyPagesPdf } from '../test/helpers/build-page-tree-pdf.js';

const pdfinfo = process.env.PDFINFO || 'pdfinfo';
const fanouts = [0, 8, 16, 32, 64];

function randomPages(count: number, length: number): number[] {
  let state = 0x512abc;
  return Array.from({ length }, () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * count);
  });
}

function median(samples: number[]): number {
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

// For each possible target page, count the child references examined by a
// reader that scans /Kids from the left and skips whole subtrees by /Count.
function meanChildrenExamined(doc: Document, fanout: number): number {
  let total = 0;
  function visit(entry: PdfObject, examined: number): void {
    const node = doc.resolve(entry);
    assert(isDict(node));
    const kids = doc.resolve(node.get('Kids'));
    if (Array.isArray(kids)) {
      if (fanout) assert(kids.length <= fanout);
      else assert.equal(kids.length, doc.Pages.length);
      kids.forEach((kid, index) => visit(kid, examined + index + 1));
    } else {
      total += examined;
    }
  }
  visit(doc.catalog().get('Pages')!, 0);
  return total / doc.Pages.length;
}

function indexedLookups(doc: Document, indices: number[]): number {
  const expected = indices.reduce((sum, i) => sum + i + 1, 0);
  const times = [];
  for (let run = 0; run < 6; run++) {
    let sum = 0;
    const start = performance.now();
    for (const i of indices) sum += doc.Pages[i].Number;
    const elapsed = performance.now() - start;
    assert.equal(sum, expected);
    if (run > 0) times.push(elapsed);
  }
  return median(times) * 1e6 / indices.length;
}

function popplerLookup(path: string, page: number): number {
  const start = performance.now();
  const result = execFileSync(pdfinfo, ['-f', String(page), '-l', String(page), '-box', path],
    { encoding: 'utf8', windowsHide: true });
  const elapsed = performance.now() - start;
  assert.match(result, new RegExp(`^Page\\s+${page} MediaBox:`, 'm'));
  return elapsed;
}

function measure(label: string, doc: Document): void {
  const objects = new Map(Array.from(doc.objectEntries(), ([ref, obj]) => [ref.num, obj]));
  const directory = mkdtempSync(join(tmpdir(), 'balanced-pages-'));
  const written: string[] = [];
  try {
    const indices = randomPages(doc.Pages.length, 262144);
    indexedLookups(doc, indices); // Exercise the JIT before the first timed candidate.
    const rows = fanouts.map(fanout => {
      const graph = fanout ? balancePageTree(objects, doc.trailer, fanout) : objects;
      const bytes = serializeDocument(graph, doc.trailer);
      const compressed = serializeDocument(graph, doc.trailer, { compressed: true }).length;
      const path = join(directory, `${fanout}.pdf`);
      writeFileSync(path, bytes);
      written.push(path);
      const reopened = Document.Open(bytes);
      assert.equal(reopened.Pages.length, doc.Pages.length);
      popplerLookup(path, 1); // Warm filesystem cache and reader executable.
      return { path, fanout: fanout || 'flat', bytes: bytes.length, compressed, refs: meanChildrenExamined(reopened, fanout),
        indexedNs: indexedLookups(reopened, indices), lookups: [] as number[] };
    });
    const pages = randomPages(doc.Pages.length, 31);
    pages.forEach((index, round) => {
      for (let i = 0; i < rows.length; i++) {
        const row = rows[(i + round) % rows.length];
        row.lookups.push(popplerLookup(row.path, index + 1));
      }
    });
    console.log(`${label} (${doc.Pages.length} pages)`);
    console.table(rows.map(row => ({ fanout: row.fanout, bytes: row.bytes, compressed: row.compressed,
      meanChildRefs: row.refs.toFixed(1), tsIndexNs: row.indexedNs.toFixed(1),
      popplerMedianMs: median(row.lookups).toFixed(1) })));
  } finally {
    for (const path of written) unlinkSync(path);
    rmdirSync(directory);
  }
}

const synthetic = Document.Open(buildManyPagesPdf(8192));
const pagesRoot = synthetic.resolve(synthetic.catalog().get('Pages'));
assert(isDict(pagesRoot));
pagesRoot.set('Resources', new Map());
measure('Synthetic', synthetic);
const word = [1, 2].map(n => Document.Open(readFileSync(`test/fixtures/compare/word2010-rev${n}.pdf`)));
measure('Word merge', Document.Merge(...Array.from({ length: 256 }, (_, i) => word[i % word.length])));
for (const path of process.argv.slice(2)) {
  // Merge through the normal importer so the control is flat for every source.
  measure(basename(path), Document.Merge(Document.Open(readFileSync(path))));
}
