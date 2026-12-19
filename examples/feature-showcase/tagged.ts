import type { Document, Page } from '../../src/index.js';
import type { AutoTagReport, StructElement, ImageEvent } from '../../src/index.js';
import { addText, cardGrid, sectionHeader, DOC_TITLE, INK, MUTED, NAVY } from './theme.js';

/** Alt text for a page-level image, or undefined to mark it an /Artifact.
 *
 *  ImageEvent.stream identifies an image XObject when present. This example
 *  classifies each placement using its drawn size, so two draws of a shared
 *  stream can get different descriptions. The 40 pt cutoff is specific to
 *  this showcase. A real description should explain the image's meaning. */
function altForImage(image: ImageEvent): string | undefined {
  const [x0, y0, x1, y1] = image.quad;
  const w = Math.abs(x1 - x0);
  const h = Math.abs(y1 - y0);
  if (Math.max(w, h) < 40) return undefined; // decoration -> /Artifact
  return `Showcase illustration, ${Math.round(w)} by ${Math.round(h)} points`;
}

/** The single whole-document tagging pass.
 *
 *  Run on the untagged document first. AutoTag rejects an existing tree
 *  by default. A forced pass reuses it and skips already marked content.
 *
 *  { title } also sets /ViewerPreferences /DisplayDocTitle: a title alone does
 *  not satisfy PDF/UA unless the viewer is told to show it. */
export function runAutoTag(doc: Document): AutoTagReport {
  return doc.AutoTag({ lang: 'en-US', title: DOC_TITLE, alt: altForImage, tables: true });
}

/** Tag one page that was filled *after* runAutoTag, so it is not left as
 *  untagged content. The block whose text starts with `heading` becomes an H2
 *  and every other block a P.
 *
 *  Hand-tagging first would create the tree before the automatic pass. */
export function handTagPage(doc: Document, page: Page, heading: string): void {
  const root = doc.GetStructTree();
  if (!root) throw new Error('handTagPage: the document is not tagged yet');
  for (const block of page.GetStructuredText()) {
    const text = block.text.trim();
    if (text.length === 0) continue;
    const el = root.Append(text.startsWith(heading) ? 'H2' : 'P');
    el.MarkContent(page, block.quad);
  }
}

/** Render elements as an indented outline, depth-first, stopping at `maxLines`
 *  so a several-hundred-element tree does not overrun its card. */
function outlineTree(children: StructElement[], maxLines: number): string[] {
  const lines: string[] = [];
  const walk = (els: StructElement[], depth: number): void => {
    for (const el of els) {
      if (lines.length >= maxLines) return;
      const title = el.Title ?? el.Alt;
      const suffix = title ? `  — ${title.slice(0, 30)}` : '';
      lines.push(`${'  '.repeat(depth)}/${el.Type}${suffix}`);
      walk(el.Children, depth + 1);
    }
  };
  walk(children, 0);
  return lines;
}

export function addTaggedShowcase(doc: Document, page: Page, report: AutoTagReport): void {
  sectionHeader(page, 'Tagged PDF & Logical Structure',
    'AutoTag over the whole document  •  /Figure vs /Artifact  •  hand-authored elements');

  const root = doc.GetStructTree();
  const total = report.headings + report.paragraphs + report.figures
    + report.artifacts + report.tables;

  addText(page,
    'AutoTag read the main sections before we added these report pages. '
    + 'It inferred headings from font sizes, paragraphs from text blocks and '
    + 'tables from dividers or aligned text. A card border alone adds no table. '
    + 'The counts below describe that pass.',
    [50, 636, 545, 700], { size: 10, color: INK, lineSpacing: 1.35 });

  const inners = cardGrid(page, [
    'AutoTag — what it produced',
    'Structure tree — first elements',
    'Images — /Figure vs /Artifact',
    'Hand-authored elements',
  ], { cols: 2, rows: 2, left: 50, right: 545, top: 620, bottom: 150 });

  // Card 1 — the report counts.
  const counts: Array<[string, number]> = [
    ['Headings (/H1../H6)', report.headings],
    ['Paragraphs (/P)', report.paragraphs],
    ['Tables (/Table)', report.tables],
    ['Figures (/Figure)', report.figures],
    ['Artifacts', report.artifacts],
    ['Total shown', total],
  ];
  counts.forEach(([label, n], i) => {
    const y = inners[0][3] - 16 - i * 15;
    addText(page, label, [inners[0][0], y, inners[0][2] - 46, y + 12],
      { size: 9.5, color: INK });
    addText(page, String(n), [inners[0][2] - 44, y, inners[0][2], y + 12],
      { size: 9.5, color: NAVY, align: 'right', font: 'Helvetica-Bold' });
  });

  // Card 2 — an excerpt of the real tree.
  const lines = root ? outlineTree(root.Children, 12) : ['(no structure tree)'];
  lines.forEach((line, i) => {
    const y = inners[1][3] - 14 - i * 11;
    addText(page, line, [inners[1][0], y, inners[1][2], y + 10],
      { size: 7.5, color: MUTED });
  });

  // Card 3 — the alt-text rule.
  addText(page,
    'ImageEvent.stream identifies the image object when available. We use '
    + 'the drawn size from quad to classify each placement. Here, images '
    + 'under 40 pt on their longest edge become artifacts. The others get '
    + 'a Figure tag with a sample description. In a real document, explain '
    + 'what the picture conveys.',
    [inners[2][0], inners[2][1], inners[2][2], inners[2][3] - 4],
    { size: 8.5, color: INK, lineSpacing: 1.3 });

  // Card 4 — why hand-tagging exists here at all.
  addText(page,
    'This page, and the three that follow it, are filled after the AutoTag pass '
    + '— they report on the finished document, so they cannot exist before it. '
    + 'They are tagged by hand instead, through StructTreeRoot.Append plus '
    + 'StructElement.MarkContent. That is the authoring API beside the heuristic '
    + 'one, and it cannot double-tag: AutoTag has already run and does not run '
    + 'again.',
    [inners[3][0], inners[3][1], inners[3][2], inners[3][3] - 4],
    { size: 8.5, color: INK, lineSpacing: 1.3 });

  addText(page,
    'AutoTag({ title }) also sets /ViewerPreferences /DisplayDocTitle — a title '
    + 'alone does not satisfy PDF/UA unless the viewer is told to show it. The '
    + 'validation section that follows reports the result.',
    [50, 112, 545, 140], { size: 8.5, color: MUTED, lineSpacing: 1.35 });
}
