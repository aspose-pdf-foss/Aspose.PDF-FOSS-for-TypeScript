import type { Table } from './tablemodel.js';
import type { Page } from './page.js';
import type { StructElement } from './struct.js';
import type { PdfRef } from './types.js';
import { blockFromLines, type PathEvent, type Rect, type TextBlock, type TextLine } from './text.js';
import { dominantFragmentSize } from './textrank.js';

// A section number and a title alone would also describe a heading or list.
function entry(text: string): { title: string; folio: string } | undefined {
  text = text.trim();
  const leader = text.search(/\.{3}|…/u);
  if (leader <= 0) return;
  const title = text.slice(0, leader), match = /^[.\s…]+(\d+|[ivxlcdm]+)$/i.exec(text.slice(leader));
  if (match && /\p{L}/u.test(title)) return { title, folio: match[1] };
}

/** Match only unique headings on the stated physical page. A different
 * pagination scheme or an ambiguous title needs a human-supplied target. */
export class ContentsTargets {
  private readonly headings = new Map<string, PdfRef | undefined>();
  private readonly entries: [StructElement, string][] = [];

  private key(page: number, title: string): string {
    return page + '/' + title.trim().replace(/^\d+(?:\.\d+)*\.?\s+/, '').replace(/\s+/g, ' ').toLowerCase();
  }

  heading(page: number, text: string, owner: StructElement): void {
    const key = this.key(page, text);
    this.headings.set(key, this.headings.has(key) ? undefined : owner.Ref);
  }

  entry(text: string, owner: StructElement): void {
    const target = entry(text);
    if (target && /^\d+$/.test(target.folio)) this.entries.push([owner, this.key(Number(target.folio), target.title)]);
  }

  connect(): void {
    for (const [owner, key] of this.entries) {
      const target = this.headings.get(key);
      if (target) owner.Dict.set('Ref', [target]);
    }
  }
}

/** A whitespace table may have swallowed the heading and following prose
 * along with the entries. Never override measured cell borders or shading. */
export function isContentsTable(table: Table): boolean {
  let entries = 0;
  for (const row of table.rows) {
    if (row.cells.some(c => !c.borders || Object.keys(c.borders).length || c.shading)) return false;
    if (entry(row.cells.map(c => c.text).join(' '))) entries++;
  }
  return entries >= 2;
}

interface Group { kind: 'toc' | 'note' | 'formula'; length: number; rule?: number }

/** Match only an isolated horizontal stroke. Its ordinal survives the
 * insertion of marked content and division of text shows by list tagging. */
export function calculationRule(path: PathEvent): Rect | undefined {
  if (path.addr.path.length || path.mcid !== undefined || path.artifact || !path.stroke
    || path.fill || path.segments.length !== 1 || path.lineWidth > 2) return;
  const [x, y, x2, y2] = path.segments[0];
  if (y === y2 && x !== x2) return [Math.min(x, x2), y, Math.max(x, x2), y];
}

function stackedRule(lines: TextLine[], i: number, rules: Rect[]): number {
  const [a, b, c] = lines.slice(i, i + 3);
  if (!c || !/^[x×+÷−-]\s*\d+(?:[.,]\d+)*$/u.test(b.text.trim())) return -1;
  const size = dominantFragmentSize(b.fragments);
  if (a.quad[1] - b.quad[1] > 1.8 * size || b.quad[1] - c.quad[1] > 1.8 * size
    || Math.abs(a.quad[0] - c.quad[0]) > size || Math.abs(a.quad[0] - b.quad[0]) > 4 * size
    || [a, c].some(l => l.quad[2] - l.quad[0] > 14 * size)) return -1;
  return rules.findIndex(([left, y, right]) => y < b.quad[1] && y > c.quad[1]
    && Math.abs(left - b.quad[0]) <= size && Math.abs(right - b.quad[2]) <= 2 * size);
}

/** An equation needs operands and a relation, or a math face and operator.
 * A symbol embedded in a sentence and an elevated citation are insufficient. */
function display(line: TextLine, page: Page): boolean {
  if (line.text.length > 100) return false;
  const s = line.text.trim().replace(/\(\d+\)$/, '').trim();
  if (!/[\p{L}\d]/u.test(s) || /[@:;]/.test(s)) return false;
  // A raised index between f and x can look like a three-letter word.
  const words = line.fragments.map(f => f.script ? ' ' : f.text).join('');
  if (words.match(/\p{L}{3,}/gu)?.some(w => !/^(?:sin|cos|tan|log|exp|lim|max|min|sqrt)$/i.test(w))) return false;
  const math = line.fragments.some(f => /(?:cmmi|cmsy|cmex|math|symbol)/i.test(f.fontName ?? ''));
  const [left, , right] = page.CropBox;
  const centered = Math.abs(line.quad[0] + line.quad[2] - left - right) <= (right - left) * 0.3;
  return ((math || centered) && /\S\s*[=≠≈≤≥<>]\s*\S/u.test(s)) || (math && /[+−×÷∫∑√]/u.test(s));
}

/** Rejoin a lowered index with its base before reading the next operand.
 * Preserve ordinary spaces and the line breaks of stacked arithmetic. */
export function formulaText(block: TextBlock): string {
  const fragments = block.lines.flatMap(l => l.fragments);
  if (!fragments.some(f => f.script)) return block.text.trim();
  let text = '';
  for (const f of fragments.sort((a, b) => a.quad[0] - b.quad[0])) {
    if (f.script) text += (f.script === 'super' ? '^' : '_') + f.text;
    else text += ' ' + f.text;
  }
  return text.trim();
}

function formulas(page: Page, lines: TextLine[], rules: Rect[], groups: Map<TextLine, Group>): void {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], existing = groups.get(line);
    if (existing) { i += existing.length - 1; continue; }
    const rule = rules.length ? stackedRule(lines, i, rules) : -1;
    if (rule >= 0 && !groups.has(lines[i + 1]) && !groups.has(lines[i + 2])) {
      groups.set(line, { kind: 'formula', length: 3, rule });
      i += 2;
    } else if (display(line, page)) {
      // Opposite baseline shifts can put the lowered index on a line of
      // its own. Only absorb a small run overlapping the formula's ink.
      const lower = lines[i + 1], size = dominantFragmentSize(line.fragments);
      const index = lower && !groups.has(lower) && lower.text.trim().length <= 3
        && lower.quad[0] >= line.quad[0] && lower.quad[2] <= line.quad[2]
        && lower.quad[3] > line.quad[1] && dominantFragmentSize(lower.fragments) < 0.9 * size;
      groups.set(line, { kind: 'formula', length: index ? 2 : 1 });
      if (index) i++;
    }
  }
}

function contents(lines: TextLine[], groups: Map<TextLine, Group>): void {
  for (let i = 0; i < lines.length;) {
    const first = lines[i++];
    if (!entry(first.text)) continue;
    const start = i - 1, size = dominantFragmentSize(first.fragments);
    while (i < lines.length && Math.abs(first.quad[2] - lines[i].quad[2]) <= size
      && lines[i - 1].quad[1] - lines[i].quad[1] <= 2.5 * size && entry(lines[i].text)) i++;
    if (i - start >= 2) groups.set(first, { kind: 'toc', length: i - start });
  }
}

const label = /^(?:\d{1,3}[.)]?|\[\d{1,3}\]|[*†‡]+)\s+\S/u;

/** Require smaller print below the last body line. Measure body size above
 * the note area so a long footnote cannot set the page's body size. */
function notes(page: Page, lines: TextLine[], footers: Set<string> | undefined, groups: Map<TextLine, Group>): void {
  if (page.Rotate) return;
  const [, bottom, , top] = page.CropBox, cutoff = bottom + (top - bottom) / 4;
  const first = lines.findIndex(l => l.quad[1] <= cutoff);
  if (first < 1) return;
  const body = dominantFragmentSize(lines.slice(0, first).flatMap(l => l.fragments));
  const sizes = lines.map(l => dominantFragmentSize(l.fragments));
  const footer = (line: TextLine) => /^\s*\d+\s+of\s+\d+\s*$/i.test(line.text)
    || footers?.has(line.text.trim().replace(/\s+/g, ' '));
  let start = lines.length;
  while (start > first && (sizes[start - 1] <= body * 0.9 || footer(lines[start - 1]))) start--;
  for (let i = start; i < lines.length;) {
    const line = lines[i], size = sizes[i++];
    if (groups.has(line) || footer(line) || !label.test(line.text.trim()) || !/\p{L}/u.test(line.text)) continue;
    const from = i - 1;
    while (i < lines.length) {
      const next = lines[i];
      if (sizes[i] !== size || lines[i - 1].quad[1] - next.quad[1] > 1.6 * size
        || next.quad[0] < line.quad[0] - 1 || next.quad[0] > line.quad[0] + 4 * size
        || label.test(next.text.trim()) || groups.has(next) || footer(next) || !next.text.trim()) break;
      i++;
    }
    groups.set(line, { kind: 'note', length: i - from });
  }
}

/** Ignore note text when ranking headings, even on a note-heavy page. */
export function headingBlocks(page: Page): TextBlock[] {
  const blocks = page.GetStructuredText(), lines = blocks.flatMap(b => b.lines);
  const groups = new Map<TextLine, Group>();
  notes(page, lines, undefined, groups);
  if (!groups.size) return blocks;
  return splitGroups(blocks, lines, groups).filter(item => item.kind === 'text').map(item => item.value);
}

export function roleBlocks(page: Page, blocks: TextBlock[], rules: Rect[], footers?: Set<string>) {
  const lines = blocks.flatMap(b => b.lines);
  const groups = new Map<TextLine, Group>();
  contents(lines, groups);
  notes(page, lines, footers, groups);
  formulas(page, lines, rules, groups);
  return splitGroups(blocks, lines, groups);
}

/** Preserve existing paragraph boundaries except where a semantic group
 * starts inside a block or spans a gap between blocks. */
function splitGroups(blocks: TextBlock[], lines: TextLine[], groups: Map<TextLine, Group>) {
  const result: { kind: 'text' | Group['kind']; value: TextBlock; rule?: number }[] = [];
  let i = 0, end = 0;
  for (const block of blocks) {
    end += block.lines.length;
    while (i < end) {
      const start = i, group = groups.get(lines[i]);
      if (group) i += group.length;
      else while (i < end && !groups.has(lines[i])) i++;
      const value = i - start === block.lines.length && i === end ? block : blockFromLines(lines.slice(start, i));
      result.push({ kind: group?.kind ?? 'text', value, rule: group?.rule });
    }
  }
  return result;
}
