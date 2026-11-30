/** What of a piece of text the resolved face cannot draw (zch2.14).
 *
 *  Invariant: a PURE LEAF. `AuthoringFont`, `TextRun` and `FontDriver` arrive
 *  as types, which is what textdecor.ts already does. No Document, no Page, no
 *  PDF object module, no `node:` import — so every rule below is testable
 *  from a string and a font with no PDF built. A caller shaper may throw.
 *
 *  Invariant: the per-character question goes through each owner's OWN
 *  predicate — EmbeddedFont.probe and encodeWinAnsi — never a reach-through
 *  to font.sfnt.cmapLookup, which stamp.ts does and a leaf should not.
 *
 *  Invariant: STRUCTURE characters are excluded, and this is the whole
 *  feature rather than a detail. Measured: encodeWinAnsi drops \n, \r and \t,
 *  so `a\nb` probes 2 of 3 codepoints — without the exclusion every code
 *  block and every hard-broken paragraph in every document carries a report.
 *
 *  Invariant: a SHAPED block gets the all-or-nothing answer only. A shaper
 *  legitimately consumes joiners and format characters (ZWJ, ZWNJ, the bidi
 *  marks), so a per-character scan reports loss where the shaper did its job.
 *
 *  Note the DIFFERENCE from `drawsNothing`, and it is why they are two
 *  functions rather than one. `coverageOf` answers "what did the author ask
 *  for that will not appear", so it skips structure. `drawsNothing` answers
 *  the painter's question, "will any bytes be emitted", for which a lone
 *  newline IS nothing. Collapsing them sends an empty line to the painter. */

import { EmbeddedFont } from './embeddedfont.js';
import { encodeWinAnsi } from './encoding.js';
import type { AuthoringFont } from './stamp.js';
import type { TextRun } from './textdecor.js';
import type { FontDriver } from './layout.js';
import { handledClusters, shapeBlockText, shapeOptionsFor, type TextShapeOptions } from './textshape.js';
import type { ShapeOpts } from './shape.js';

/** Characters the layout engine consumes as structure rather than ink. */
const STRUCTURE = new Set(['\n', '\r', '\t']);

/** Cap on `lost`, so a page of Cyrillic does not become a report field. */
const LOST_CAP = 32;

/** What a face will not draw of the text it was given. */
export interface Undrawable {
  /** The DISTINCT undrawable characters, in first-appearance order, capped. */
  lost: string;
  /** True when NOTHING drew: the block is blank, not merely thinner. */
  all: boolean;
}

/** Can `font` draw this single character? */
function canDraw(font: AuthoringFont, ch: string): boolean {
  return font instanceof EmbeddedFont
    ? font.probe(ch) > 0
    : encodeWinAnsi(ch).length > 0;
}

/** How much of a long text is probed before the whole of it is (`pl2h`).
 *  Ordinary text draws on its first character; a block that draws NOTHING is
 *  normally short — an empty run, a lone newline, an unencodable word. */
const PROBE_HEAD = 64;

/** The painter's question: will showing `text` through `driver` emit anything?
 *  Exported so stamp.ts's early returns and this module state it once.
 *
 *  A PREFIX that draws already answers it, and the whole text is probed only
 *  when the prefix drew nothing (`pl2h`). Probing encodes: `probe` is
 *  `encodeWinAnsi(t).length` for a Standard-14 face, so asking about a
 *  megabyte allocates a megabyte — and a paginated block asks once per page
 *  over a remainder that starts out as the whole text, which is quadratic.
 *  The answer is still exactly `probe(text) === 0`, since a driver that draws
 *  a prefix draws a text containing it. */
export function drawsNothing(text: string, driver: FontDriver): boolean {
  if (text.length === 0) return true;
  if (text.length > PROBE_HEAD) {
    // Cut at a code point boundary, so a surrogate pair is never probed as a
    // lone half — which no face draws, and which would cost the fast path.
    const c = text.charCodeAt(PROBE_HEAD - 1);
    const cut = c >= 0xd800 && c <= 0xdbff ? PROBE_HEAD - 1 : PROBE_HEAD;
    if (driver.probe(text.slice(0, cut)) > 0) return false;
  }
  return driver.probe(text) === 0;
}

/** Positive and negative entries describe a callback cluster. A zero keeps
 *  the nominal probe for input whose script/level run the caller declined. */
function callbackCoverage(text: string, font: EmbeddedFont, so: ShapeOpts, blockLayout: boolean) {
  const coverage = new Int8Array(text.length);
  const runs = blockLayout ? shapeBlockText(font, text, so) : font.shapeText(text, so);
  for (const cluster of handledClusters(runs))
    coverage.fill(cluster.covered ? 1 : -1, cluster.start, cluster.end);
  return coverage;
}

/** What `content` asks for that its face(s) cannot draw, or `undefined` when
 *  every character draws. A `TextRun` is judged against its own `font`, falling
 *  back to `blockFont` — the rule resolveRuns already applies, and a second
 *  rule here would report a run against a face it is not drawn in. */
export function coverageOf(
  content: string | TextRun[], blockFont: AuthoringFont, shaped: boolean,
  callShape?: boolean, block: TextShapeOptions = {}, layout?: { softHyphens: boolean },
): Undrawable | undefined {
  const parts = typeof content === 'string'
    ? [{ text: content, font: blockFont, shaped, options: block }]
    : content.map((r) => {
      const font = r.font ?? blockFont;
      return { text: r.text, font, options: r, shaped: font instanceof EmbeddedFont
        && (r.shape ?? callShape ?? (font === blockFont ? shaped : font.shape)) };
    });

  let drew = false;
  const seen = new Set<string>();
  const lost: string[] = [];
  for (const p of parts) {
    let partDrew = false;
    const missing = new Set<string>();
    // A handled run can compose text without a nominal cmap entry or return
    // .notdef for a mapped character. Declined text keeps its original probe.
    const callbackFont = p.shaped && p.font instanceof EmbeddedFont && p.font.shaper ? p.font : undefined;
    const so = callbackFont && shapeOptionsFor(callbackFont, { ...p.options, shape: true }, block);
    const visible = callbackFont && layout?.softHyphens ? p.text.replaceAll('\u00ad', '') : p.text;
    const fragments = callbackFont && layout ? visible.split('\n') : [visible];
    for (const fragment of fragments) {
      const coverage = callbackFont && so ? callbackCoverage(fragment, callbackFont, so, layout !== undefined) : undefined;
      let cp = 0;
      for (const ch of fragment) {
        const state = coverage?.[cp++] ?? 0;
        if (STRUCTURE.has(ch)) continue;
        if (state > 0 || (state === 0 && canDraw(p.font, ch))) { drew = true; partDrew = true; continue; }
        if (!seen.has(ch) && missing.size < LOST_CAP) missing.add(ch);
      }
    }
    // A shaped span may legitimately consume joiners or formatting characters.
    // An unshaped neighbour must still report its own missing characters.
    if (p.shaped && partDrew) continue;
    for (const ch of missing) {
      if (seen.has(ch)) continue;
      seen.add(ch);
      if (lost.length < LOST_CAP) lost.push(ch);
    }
  }
  if (lost.length === 0) return undefined;
  return { lost: lost.join(''), all: !drew };
}
