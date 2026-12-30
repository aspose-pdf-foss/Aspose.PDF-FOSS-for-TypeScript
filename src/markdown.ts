import type { MdDocument } from './mdast.js';
import { parseBlocks } from './mdblock.js';
import { parseInlines } from './mdinline.js';
import { resolveFootnotes } from './mdgfm.js';

/** Options for `parseMarkdown`. */
export interface MarkdownOptions {
  /** Enable pipe tables, task items, strikethrough, extended autolinks and
   *  footnotes. Defaults to CommonMark 0.31.2. Raw HTML stays in the tree.
   *  HTML consumers can apply `filterDisallowedHtml` separately. */
  gfm?: boolean;
}

/** Parse CommonMark 0.31.2 into an abstract syntax tree.
 *
 *  Unrecognized syntax stays literal. The result has no source positions
 *  and can be passed directly to any `AddMarkdown` method. Choose `gfm`
 *  here when reusing the tree. Rendering a tree never reparses its text.
 *  The tree is independent of page geometry and document font handles. */
export function parseMarkdown(src: string, options?: MarkdownOptions): MdDocument {
  const gfm = options?.gfm === true;
  // Line endings normalize on entry and NUL becomes U+FFFD, as the spec requires.
  const text = src.replace(/\r\n?/g, '\n').replace(/\0/g, '�');
  const lines = text.split('\n');
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  const { doc, refs } = parseBlocks(lines, gfm);
  parseInlines(doc, refs, gfm);
  if (gfm) resolveFootnotes(doc);
  return doc;
}
