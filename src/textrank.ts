import { runOperation, type OperationContext, type OperationSteps } from './operation.js';
import type { Document } from './document.js';
import type { Page } from './page.js';
import type { TextBlock, TextFragment } from './text.js';

/** Round a font size to the nearest half point so near-identical sizes bucket together. */
export function roundSize(s: number): number { return Math.round(s * 2) / 2; }

/** The size bucket with the most characters among `fragments`. */
export function dominantFragmentSize(fragments: TextFragment[], bucket = roundSize): number {
  const chars = new Map<number, number>();
  for (const f of fragments) {
    const sz = bucket(f.fontSize);
    chars.set(sz, (chars.get(sz) ?? 0) + f.text.length);
  }
  let best = 0, bestC = -1;
  for (const [sz, c] of chars) if (c > bestC) { bestC = c; best = sz; }
  return best;
}

/** The size bucket with the most characters among a block's fragments. */
export function dominantSize(block: TextBlock, bucket = roundSize): number {
  return dominantFragmentSize(block.lines.flatMap((l) => l.fragments), bucket);
}

/** Heading-size → level map (largest = H1, capped at H6), from every fragment
 *  across the document: the size with the most characters is body text; larger
 *  distinct sizes become headings. */
export function headingRanks(doc: Document, blocks?: (page: Page) => TextBlock[]): Map<number, number> {
  return runOperation('headingRanks', undefined, (context) => headingRanksSteps(doc, context, doc.Pages, blocks));
}

/** @internal Shared resumable algorithm; delegate within the parent context. */
export function* headingRanksSteps(doc: Document, context: OperationContext, pages = doc.Pages,
  blocks = (page: Page) => page.GetStructuredText()): OperationSteps<Map<number, number>> {
  const chars = new Map<number, number>();
  let completed = 0;
  for (const page of pages) {
    for (const block of blocks(page)) {
      for (const line of block.lines) for (const f of line.fragments) {
        const sz = roundSize(f.fontSize);
        chars.set(sz, (chars.get(sz) ?? 0) + f.text.length);
      }
    }
    yield context.progress('headings', ++completed, pages.length, page.Number);
  }
  let bodySize = 0, bodyChars = -1;
  for (const [sz, c] of chars) if (c > bodyChars) { bodyChars = c; bodySize = sz; }
  const larger = [...chars.keys()].filter((s) => s > bodySize + 0.5).sort((a, b) => b - a);
  const ranks = new Map<number, number>();
  larger.forEach((s, i) => ranks.set(s, Math.min(i + 1, 6)));
  return ranks;
}
