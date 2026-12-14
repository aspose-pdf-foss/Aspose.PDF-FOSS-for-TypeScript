// Coordinate-based content walking: thread the CTM/text-state machine across a
// page's content streams (and into Form XObjects), emitting positioned glyph
// events with provenance. `extractText` and `mapRegions` are thin consumers.
import type { Document } from './document.js';
import type { Page } from './page.js';
import type { ContentAddr } from './editcontent.js';
import { PdfDict, PdfObject, PdfStream, isDict, isName, isArray, isString, isStream, name } from './types.js';
import { parseContentStream, type ContentOp, type ContentTokenBudget } from './content.js';
import { inflateStream } from './flate.js';
import { TextFont, glyphDisplacement, tjShift } from './font.js';
import { recoverGlyphs, type GlyphRecoveryOptions } from './glyphrecovery.js';
import {
  Rgb, ColorConverter, deviceGray, cmykToRgb, resolveColorSpace,
} from './colorspace.js';
// textrank.ts imports this module type-only, so this value edge closes no cycle.
import { dominantFragmentSize, roundSize } from './textrank.js';
import { ocVisibilityFor, ocVisible, OcStack, type OcVisibility } from './ocvisible.js';
// metadata.ts owns PDF text-string decoding and depends on the encoding table.
import { decodePdfText } from './metadata.js';
import { rethrowLimit } from './errors.js';
import { decodePageContentStreams, pageContentStreams } from './pagecontent.js';

/** 2x3 affine matrix [a b c d e f] with row-vector convention:
 *  x' = a*x + c*y + e ; y' = b*x + d*y + f. */
export type Matrix = [number, number, number, number, number, number];
export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** m followed by n: point p -> (p·m)·n. */
export function mul(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[1] * n[2],
    m[0] * n[1] + m[1] * n[3],
    m[2] * n[0] + m[3] * n[2],
    m[2] * n[1] + m[3] * n[3],
    m[4] * n[0] + m[5] * n[2] + n[4],
    m[4] * n[1] + m[5] * n[3] + n[5],
  ];
}
export function apply(m: Matrix, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}
/** Inverse of a 2×3 affine matrix. Throws when the linear part is singular. */
export function invert(m: Matrix): Matrix {
  const [a, b, c, d, e, f] = m;
  const det = a * d - b * c;
  if (det === 0) throw new Error('invert: singular matrix');
  return [
    d / det, -b / det, -c / det, a / det,
    (c * f - d * e) / det, (b * e - a * f) / det,
  ];
}
export function translate(tx: number, ty: number): Matrix {
  return [1, 0, 0, 1, tx, ty];
}
/** Vertical scale magnitude of a matrix (effective font-size multiplier). */
export function vscale(m: Matrix): number {
  return Math.hypot(m[2], m[3]) || 1;
}

/** The aligned bounding box of `bbox` transformed by `m` (a form's /Matrix),
 *  returned as `[w, h]`; `undefined` for a degenerate (zero-area) box.
 *
 *  Exported because both placements need it: N-up's contain fit and a
 *  template's. It lives here beside {@link placementMatrix} rather than in
 *  compose.ts, which is page-to-page composition and the wrong direction for
 *  an authoring primitive to import from. */
export function transformedExtent(bbox: number[], m: Matrix): [number, number] | undefined {
  const corners: [number, number][] = [
    apply(m, bbox[0], bbox[1]), apply(m, bbox[2], bbox[1]),
    apply(m, bbox[2], bbox[3]), apply(m, bbox[0], bbox[3]),
  ];
  const xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1]);
  const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  return w === 0 || h === 0 ? undefined : [w, h];
}

/** The `cm` matrix that places a Form XObject with the given /BBox and /Matrix so
 *  its transformed bounding box maps exactly onto `rect` — the algorithm PDF
 *  viewers use (PDF 32000-1 §12.5.5): transform the BBox corners by the Matrix,
 *  take their aligned bounding box, then scale/translate that onto `rect`. The
 *  `Do` applies the XObject /Matrix itself, so only this matrix is emitted.
 *  Returns undefined for a degenerate (zero-area) transformed box. */
export function placementMatrix(bbox: number[], m: Matrix, rect: number[]): Matrix | undefined {
  const corners: [number, number][] = [
    apply(m, bbox[0], bbox[1]),
    apply(m, bbox[2], bbox[1]),
    apply(m, bbox[2], bbox[3]),
    apply(m, bbox[0], bbox[3]),
  ];
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  const txMin = Math.min(...xs), txMax = Math.max(...xs);
  const tyMin = Math.min(...ys), tyMax = Math.max(...ys);
  const tw = txMax - txMin, th = tyMax - tyMin;
  if (tw === 0 || th === 0) return undefined;

  const rx0 = Math.min(rect[0], rect[2]), rx1 = Math.max(rect[0], rect[2]);
  const ry0 = Math.min(rect[1], rect[3]), ry1 = Math.max(rect[1], rect[3]);
  const sx = (rx1 - rx0) / tw;
  const sy = (ry1 - ry0) / th;
  return [sx, 0, 0, sy, rx0 - sx * txMin, ry0 - sy * tyMin];
}

/** Place a form's `bbox` (under its /Matrix `m`) inside `rect`
 *  (`[x0, y0, x1, y1]`) scaled UNIFORMLY and centred, preserving aspect ratio;
 *  `undefined` for a degenerate box. Contrast {@link placementMatrix}, which
 *  fills the rect exactly and may stretch.
 *
 *  One owner, deliberately: N-up imposition and a placed template both need
 *  "scale uniformly and centre", and two copies is how the two come to
 *  disagree about one placement. The body is `placeFitted`'s, verbatim — it
 *  computes the fitted sub-rect and then delegates, so the result is
 *  arithmetically identical to what N-up produced before the extraction. */
export function containMatrix(bbox: number[], m: Matrix, rect: number[]): Matrix | undefined {
  const ext = transformedExtent(bbox, m);
  if (ext === undefined) return undefined;
  const [tw, th] = ext;
  const rx0 = Math.min(rect[0], rect[2]), rx1 = Math.max(rect[0], rect[2]);
  const ry0 = Math.min(rect[1], rect[3]), ry1 = Math.max(rect[1], rect[3]);
  const cw = rx1 - rx0, ch = ry1 - ry0;
  const s = Math.min(cw / tw, ch / th);
  const fw = tw * s, fh = th * s;
  const x0 = rx0 + (cw - fw) / 2;
  const y0 = ry0 + (ch - fh) / 2;
  return placementMatrix(bbox, m, [x0, y0, x0 + fw, y0 + fh]);
}

/** A positioned text run in device space. */
export interface Run {
  x: number;      // device-space origin X
  endX: number;   // estimated device-space end X (for gap detection)
  y: number;      // device-space baseline Y
  text: string;
  size: number;   // effective font size in device units
  /** Vertical writing (`/WMode 1`): the run reads downward and `endY` is where
   *  it ends. Columns then order right-to-left. */
  vertical?: boolean;
  endY?: number;
  /** Baseline angle in radians, present only when the baseline is not
   *  horizontal (w7jf); `endY` then carries the pen end's y. */
  angle?: number;
}

/** A run carrying an optional provenance ref attached to each of its chars. */
export interface RefRun<T> extends Run { ref?: T; }

/** Build the layout run for one glyph event. The three callers that lay text
 *  out — `extractText`, structure-tree text and positioned search — had this
 *  written out identically, and a vertical run needs two more fields than a
 *  horizontal one, so only one of the three would have grown them. */
export function runFromGlyph<T>(e: GlyphEvent, ref?: T): RefRun<T> {
  const [x0, y0, x1, y1] = e.quad;
  if (e.vertical) {
    // Column axis is the cell's centre X; the run reads from its top down.
    const cx = (x0 + x1) / 2;
    return { x: cx, endX: cx, y: y1, endY: y0, text: e.text, size: e.fontSize, vertical: true, ref };
  }
  if (!isUpright(e.angle)) {
    return { x: x0, endX: e.penEnd[0], y: y0, endY: e.penEnd[1], text: e.text, size: y1 - y0, angle: e.angle, ref };
  }
  return { x: x0, endX: x1, y: y0, text: e.text, size: y1 - y0, ref };
}

/** Within ANGLE_TOL of horizontal: the tolerance fragment merging already uses. */
const ANGLE_TOL = 0.01;
const TWO_PI = 2 * Math.PI;
const normAngle = (a: number): number => ((a % TWO_PI) + TWO_PI) % TWO_PI;
function isUpright(a: number): boolean {
  const n = normAngle(a);
  return n < ANGLE_TOL || TWO_PI - n < ANGLE_TOL;
}

/** Lay runs out into lines (by Y) and order/space them (by X), returning the
 *  assembled text plus, for every character, the ref of the run that produced
 *  it (`undefined` for inserted spaces and line breaks). The single source of
 *  truth behind both `assembleLines` and positioned text search.
 *
 *  **Invariant:** `refs.length === text.length` — `refs[i]` is the glyph that
 *  drew code unit `text[i]`, `undefined` for a space or line break inserted
 *  here. An astral character gets TWO entries. Every consumer indexes `text`
 *  by code unit, and one entry per code point put every later match on the
 *  wrong glyphs. */
export function layoutLines<T>(runs: RefRun<T>[]): { text: string; refs: (T | undefined)[] } {
  const items = runs.filter((r) => r.text.length > 0);
  if (items.length === 0) return { text: '', refs: [] };

  // One layout per baseline angle (w7jf): a stamp at 45 degrees and the body
  // text under it have no common line order, so each reads in its own frame.
  // Upright first, then each other angle in ascending order. An all-upright
  // page has a single group and takes exactly the path it always took.
  const angled = items.filter((r) => !r.vertical && r.angle !== undefined);
  if (angled.length > 0) {
    const groups = new Map<number, RefRun<T>[]>();
    for (const r of angled) {
      const key = Math.round(normAngle(r.angle!) / ANGLE_TOL);
      const g = groups.get(key);
      if (g) g.push(r); else groups.set(key, [r]);
    }
    const parts = [layoutLines(items.filter((r) => r.vertical || r.angle === undefined))];
    for (const key of [...groups.keys()].sort((a, b) => a - b)) parts.push(layoutOneDirection(groups.get(key)!));
    const kept = parts.filter((p) => p.text.length > 0);
    return {
      text: kept.map((p) => p.text).join('\n'),
      refs: kept.flatMap((p, i) => (i === 0 ? p.refs : [undefined, ...p.refs])),
    };
  }

  const vertical = items.filter((r) => r.vertical);
  if (vertical.length === 0) return layoutOneDirection(items);
  const horizontal = items.filter((r) => !r.vertical);
  if (horizontal.length === 0) return layoutOneDirection(vertical);

  // A page can mix directions — vertically-set Japanese body text with a
  // horizontal running head or folio. There is no single ordering that is right
  // for both, so each group is laid out under its own rule and the vertical
  // body comes first, which is the content of such a page. Interleaving them by
  // position would put the folio in the middle of a column.
  const a = layoutOneDirection(vertical);
  const b = layoutOneDirection(horizontal);
  return {
    text: `${a.text}\n${b.text}`,
    refs: [...a.refs, undefined, ...b.refs],
  };
}

/**
 * Where a run sits, in coordinates that make one algorithm serve both writing
 * directions: `line` selects the line or column and sorts earliest-first, and
 * `start`/`end` run along the writing direction, also increasing.
 *
 * Horizontal text reads down the page and left to right, so `line` is the
 * negated baseline Y (PDF Y is up, and the topmost line comes first) and the
 * along-axis is X as it stands. Vertical text reads right to left in columns,
 * each column top to bottom, so *both* axes negate. That falls out of the same
 * arithmetic rather than needing a second copy of the layout with the
 * comparisons flipped — which is how the gap rule and the tolerance end up
 * differing between the two directions.
 */
function axisKeys<T>(r: RefRun<T>): { line: number; start: number; end: number } {
  // A run on a rotated baseline (w7jf) is projected onto that baseline: along
  // it is start/end, across it is the line. At angle 0 this is the horizontal
  // case below exactly, which is why an upright run never takes this branch.
  if (r.angle !== undefined) {
    const c = Math.cos(r.angle), s = Math.sin(r.angle);
    const ey = r.endY ?? r.y;
    return { line: r.x * s - r.y * c, start: r.x * c + r.y * s, end: r.endX * c + ey * s };
  }
  return r.vertical
    ? { line: -r.x, start: -r.y, end: -(r.endY ?? r.y) }
    : { line: -r.y, start: r.x, end: r.endX };
}

/** Lay out runs that all read the same way. */
function layoutOneDirection<T>(items: RefRun<T>[]): { text: string; refs: (T | undefined)[] } {
  const keyed = items.map((r) => ({ r, k: axisKeys(r) }));
  keyed.sort((a, b) => (a.k.line - b.k.line) || (a.k.start - b.k.start));

  const lines: typeof keyed[] = [];
  let current: typeof keyed = [];
  let lineKey = keyed[0].k.line;
  for (const it of keyed) {
    const tol = Math.max(2, 0.5 * it.r.size);
    if (current.length === 0 || Math.abs(it.k.line - lineKey) <= tol) {
      current.push(it);
      // weight lineKey toward the line's first (tallest) run
    } else {
      lines.push(current);
      current = [it];
      lineKey = it.k.line;
    }
  }
  if (current.length) lines.push(current);

  const chars: string[] = [];
  const refs: (T | undefined)[] = [];
  lines.forEach((line, li) => {
    line.sort((a, b) => a.k.start - b.k.start);
    const start = chars.length;
    let prevEnd: number | undefined;
    for (const { r, k } of line) {
      if (prevEnd !== undefined) {
        const gap = k.start - prevEnd;
        const last = chars[chars.length - 1];
        if (gap > 0.25 * r.size && last !== ' ' && !r.text.startsWith(' ')) {
          chars.push(' '); refs.push(undefined);
        }
      }
      // One ref per UTF-16 CODE UNIT, not per code point: `text` is indexed by
      // code unit (findRanges, buildMatch, compare.ts), so a per-code-point
      // ref list falls one behind after every astral character.
      for (const ch of r.text) {
        chars.push(ch);
        for (let u = 0; u < ch.length; u++) refs.push(r.ref);
      }
      prevEnd = k.end;
    }
    // Trim trailing whitespace on this line (mirrors /\s+$/).
    while (chars.length > start && /\s/.test(chars[chars.length - 1])) {
      chars.pop(); refs.pop();
    }
    if (li < lines.length - 1) { chars.push('\n'); refs.push(undefined); }
  });
  return { text: chars.join(''), refs };
}

/** Group runs into lines (by Y) and order/space them (by X) into a string. */
export function assembleLines(runs: Run[]): string {
  return layoutLines(runs).text;
}

/** A positioned glyph with provenance back to the operator that drew it. */
export interface GlyphEvent {
  /** True only for a search hit decoded by opt-in outline matching. */
  inferred?: true;
  addr: ContentAddr;
  /** The font active when this glyph was shown (for re-encoding on replace). */
  font: TextFont;
  /** Device-space axis box [x0,y0,x1,y1]: x from the pen span, y from baseline..baseline+size. */
  quad: [number, number, number, number];
  /** Effective font size in device units (quad height: fontSize * CTM vscale). */
  fontSize: number;
  /** Baseline angle in radians: atan2 of the text→device matrix x-basis. 0 = horizontal. */
  angle: number;
  /** Device-space pen position after this glyph: where its advance ends.
   *  For horizontal text `quad[2]` is its x; this carries the y as well, which
   *  a run on a rotated baseline needs to know its own length (w7jf). */
  penEnd: [number, number];
  text: string;
  /** Index within a TJ array element list; 0 for Tj/'/". */
  elementIndex: number;
  /** This glyph's code offset/length within its show string. */
  byteStart: number;
  byteLen: number;
  /** Glyph-space advance *along the writing direction* (em units), font size
   *  and char/word spacing folded in, CTM/hscale divided out. The TJ numeric
   *  adjustment that reproduces this glyph's advance is `-1000 * advance`;
   *  redaction uses this to drop a glyph while keeping following glyphs in
   *  place. Under `/WMode 1` this is the vertical displacement, and negative —
   *  which is what keeps the same TJ arithmetic working on the other axis. */
  advance: number;
  /** True when the font's CMap is `/WMode 1`: the glyph advances down the page,
   *  and `quad` is the cell it occupies rather than a baseline-anchored box. */
  vertical?: boolean;
  /** The innermost active marked-content MCID when this glyph was drawn,
   *  or undefined outside any MCID-bearing marked-content sequence. */
  mcid?: number;
  /** True when this glyph was drawn inside an /Artifact marked-content scope. */
  artifact?: boolean;
  /** Address of the innermost enclosing /Artifact BMC/BDC. `artifact` says THAT
   *  this is decoration; this says WHICH scope declared it. */
  artifactScope?: ContentAddr;
  /** The fill colour in force when this glyph was shown, RGB 0..255.
   *
   *  Absent when the fill is black, which is the PDF initial value — the fence
   *  `TextFragment.bold`/`.italic` already set. A key present on every glyph
   *  would move every fixture that compares an event.
   *
   *  **Invariant:** this is deliberately NOT carried onto `TextFragment`.
   *  `fragmentsFromGlyphs` merges consecutive glyphs sharing font, size and
   *  baseline *across* show operators, and colour is not part of that identity,
   *  so a fragment spanning a colour change could only report one of them —
   *  painting a whole line the colour of its first word. Adding it to the
   *  identity instead would move every untagged fragment snapshot and disturb
   *  the premise `docmodel.ts`'s link recovery is written against.
   *  `docxgroup.ts` groups glyphs rather than fragments for exactly this. */
  color?: Rgb;
  /** /Tr, the text rendering mode in force when this glyph was shown, when it
   *  is not 0.
   *
   *  **Absent means 0**, the PDF initial value — `color`'s rule, and for
   *  `color`'s reason: a key present on every glyph would move every fixture
   *  that compares an event. Read by ISO 14289-2's glyph rules, four of which
   *  exempt mode 3 (invisible text, the OCR layer of a scanned page). */
  renderMode?: number;
  /** The `Do` operators that drew the Form XObject holding this glyph,
   *  outermost first, each addressed in the scope it sits in; absent in page
   *  content. `addr.path` names WHICH form; this says which DRAWING of it, so a
   *  form drawn twice can be told apart (g0ky.5). */
  drawnBy?: readonly ContentAddr[];
  /** The character CODE this glyph was selected by — the bytes the show string
   *  actually held, before any CMap.
   *
   *  **Invariant: carried here rather than re-derived from `byteStart`/
   *  `byteLen`.** CLAUDE.md records that every consumer which re-derived it
   *  that way "drew the right glyph for `/Identity-H` and the wrong one for
   *  every other CMap, silently" — a code is not a CID except under Identity,
   *  and both numbers are valid glyph ids, so the mistake throws nothing.
   *  Present on every glyph rather than absent-by-default, unlike `renderMode`:
   *  there is no initial value to mean "unset", and nothing in the suite
   *  compares a whole glyph event, so it moves no fixture. */
  code: number;
  /** The CID this glyph selects, which is what indexes a composite font's `/W`
   *  and its glyph program. Equal to `code` for a simple font and for
   *  `/Identity-H`; different for every other CMap. */
  cid: number;
  /** The resource name `Tf` selected this glyph's font under, `''` when no
   *  `Tf` did, and the size it stated (u3l5.2). REQUIRED, like `code`: a
   *  replace that switches to another font writes `/tfKey tfSize Tf` to switch
   *  back and must never guess. Note the key is resolved where the font was
   *  SET — for a form inheriting the page's text state (mih4) that is not the
   *  form's own resources. */
  tfKey: string;
  tfSize: number;
  /** `Tc`, `Tw` and `Tz` (as a fraction, 1 = 100%) in force (u3l5.4).
   *  REQUIRED, like `tfSize`: an edit that measures a replacement must apply
   *  the same spacing the pen will, and must never guess. */
  charSpacing: number;
  wordSpacing: number;
  hscale: number;
  /** The text matrix at this glyph's START, the line matrix and the CTM in
   *  force (u3l5.5). REQUIRED: an edit that moves a glyph writes a `Tm` with
   *  this glyph's own scale and a solved translation, and restores the line
   *  matrix after a paragraph, so it must never guess them. The glyph's
   *  origin is `apply(mul(tm, ctm), 0, rise)`, which is `quad`'s corner. */
  tm: Matrix;
  tlm: Matrix;
  ctm: Matrix;
  /** `/ActualText`, `/Alt` and `/Lang` inherited from the marked-content stack
   *  — the innermost BDC in scope that states each key.
   *
   *  **Absent when no BDC in scope states any of them**, `color`'s and
   *  `renderMode`'s rule, which is what keeps every existing fixture that
   *  compares an event byte-identical.
   *
   *  **Invariant: it rides on the GLYPH and not on `MarkedContentEvent`**,
   *  which fires ONLY when an `/MCID` resolves (`q7hc.1`). A BDC may carry
   *  `/ActualText` with no `/MCID` at all, and ISO 14289-2 8.4.3-1 reads
   *  exactly that case — veraPDF's `containsStringKey` checks the inherited
   *  marked-content attribute BEFORE it looks at the structure element. */
  mcProps?: { actualText?: string; alt?: string; lang?: string };
  /** Outermost replacement span for this glyph. Identity distinguishes occurrences,
   *  including separate invocations of the same Form. */
  actualTextSpan?: { readonly text: string };
  /** The operators that re-establish the fill colour in force when this glyph
   *  was shown (u3l5.3), for an edit that changes the colour and must put it
   *  back. **Absent means the PDF initial fill**, DeviceGray black — `color`'s
   *  rule, for `color`'s reason.
   *
   *  **Invariant:** `path` is the scope whose /Resources a colour-space NAME
   *  in `ops` was looked up in. A form inherits its caller's fill, so a name
   *  set on the page may not resolve inside the form; a consumer re-emitting
   *  `ops` in another scope must check that every name is a device family
   *  first. */
  fillState?: FillState;
  /** The operators that re-establish the STROKE colour in force (u3l5.9),
   *  under `fillState`'s rules: absent means the initial stroke, DeviceGray
   *  black, and `path` is where a colour-space name in `ops` was looked up. */
  strokeState?: FillState;
}

/** See `GlyphEvent.fillState`. */
export interface FillState { ops: readonly ContentOp[]; path: readonly string[] }

/** A placed image with provenance. */
export interface ImageEvent {
  addr: ContentAddr;
  /** Device-space box of the unit square mapped through the CTM. */
  quad: [number, number, number, number];
  /** The CTM active at the image draw (maps the image unit square to device). */
  ctm: Matrix;
  kind: 'xobject' | 'inline';
  /** The image XObject that was drawn. Undefined for an inline image, whose
   *  samples live in the content op itself (`addr`) and in no object. */
  stream?: PdfStream;
  /** The innermost active marked-content MCID, or undefined when untagged. */
  mcid?: number;
  /** True when drawn inside an /Artifact marked-content scope. */
  artifact?: boolean;
  /** Address of the innermost enclosing /Artifact BMC/BDC. */
  artifactScope?: ContentAddr;
}

/** A painted vector path, its subpaths flattened to page-space segments. */
export interface PathEvent {
  addr: ContentAddr;
  segments: [number, number, number, number][];
  stroke: boolean;
  fill: boolean;
  lineWidth: number;
  /** The innermost active marked-content MCID when this path was painted,
   *  or undefined outside any MCID-bearing marked-content sequence. */
  mcid?: number;
  /** True when this path was painted inside an /Artifact marked-content scope. */
  artifact?: boolean;
  /** Address of the innermost enclosing /Artifact BMC/BDC. */
  artifactScope?: ContentAddr;
}

/** An /Artifact marked-content scope opening: `/Artifact BMC` or
 *  `/Artifact <<props>> BDC`.
 *
 *  Fired at the OPENING op, so it precedes every ink event inside it — and an
 *  artifact enclosing nothing is still reported, which is the one shape a
 *  consumer reading only ink events provably cannot see. */
export interface ArtifactEvent {
  /** Where the BMC/BDC op sits. Every ink event inside this scope carries an
   *  equal `artifactScope`. */
  addr: ContentAddr;
  /** The property list: a BDC's inline dict, or the dict its name resolved to
   *  through /Resources /Properties. Undefined for a bare `/Artifact BMC`. */
  properties?: PdfDict;
  /** The enclosing artifact scope, when this one opened inside another —
   *  including one inherited across a Form XObject boundary. */
  parent?: ContentAddr;
}

/** A `BDC` that opens a STRUCTURE CONTENT ITEM — a marked-content sequence
 *  whose property list carries an /MCID.
 *
 *  Fired at the OPENING op, as `ArtifactEvent` is, which is what makes a
 *  sequence enclosing no ink reportable at all.
 *
 *  **Invariant:** it fires ONLY when an /MCID resolves. The walker already
 *  computes `mcidFromProps` in this branch, so the narrowing costs nothing —
 *  and it means the event has exactly one meaning rather than overlapping the
 *  `artifact` channel, since an `/Artifact` BDC carries no /MCID and the two
 *  provably cannot both fire for one op. */
export interface MarkedContentEvent {
  /** Where the BDC op sits. */
  addr: ContentAddr;
  /** The tag operand — `/P` in `/P <</MCID 0>> BDC`. This is the name a
   *  retyping edit rewrites; nothing in this library READS it, which is why a
   *  test for such an edit must assert emitted bytes. */
  tag: string;
  /** The /MCID the property list carries. */
  mcid: number;
  /** The property list: the BDC's inline dict, or the dict its name resolved to
   *  through /Resources /Properties. */
  properties?: PdfDict;
}

export interface ContentVisitor {
  /** Observe one executed Form draw, including all of its nested ink. */
  enterForm?(name: string, stream: PdfStream, addr: ContentAddr): () => void;
  /** Observe the lifetime of a BDC property list across page streams and
   * nested Form draws. The returned callback runs as that sequence ends. */
  openProperties?(addr: ContentAddr, properties: PdfDict, owner: PdfDict): () => void;
  glyph?(e: GlyphEvent): void;
  /** Inline samples are available to encoders without synthesizing an XObject for other visitors. */
  image?(e: ImageEvent, inline?: ContentOp['inlineImage']): void;
  path?(e: PathEvent): void;
  artifact?(e: ArtifactEvent): void;
  marked?(e: MarkedContentEvent): void;
}

const MAX_XOBJECT_DEPTH = 8;

interface TextState {
  tm: Matrix; tlm: Matrix;
  font?: TextFont; fontSize: number;
  /** The resource name the `Tf` that set `font` used (u3l5.2). Graphics state
   *  like the font itself, so `q`/`Q` scope it and a form inherits it. */
  fontKey?: string;
  charSp: number; wordSp: number; hscale: number; leading: number; rise: number;
  /** /Tr, the text rendering mode (32000-2 9.3.6). 0 is the initial value. */
  renderMode: number;
}

/** The part of `TextState` that is GRAPHICS STATE (32000-2 9.3.1) — every
 *  field but the two matrices, which belong to one text object and are reset
 *  by `BT` instead. `q` saves exactly this and `Q` restores it.
 *
 *  **Invariant (`g5x6`):** it is derived by `Omit`, never listed, so a text
 *  state parameter added to `TextState` later is scoped by `q`/`Q` without
 *  anyone remembering to. Until `g5x6` the stack held `renderMode` alone and
 *  `Tc`/`Tw`/`Tz`/`TL`/`Ts`/`Tf` persisted across a `Q`, which moved glyphs:
 *  a `Tz` or `Ts` set inside a `q` misplaced every later quad on the page. */
type TextGState = Omit<TextState, 'tm' | 'tlm'>;

function saveTextState(st: TextState): TextGState {
  const { tm: _tm, tlm: _tlm, ...rest } = st;
  // `font` and `fontKey` are stated even when unset: `Q` restores with
  // Object.assign, which leaves a key the saved state lacks untouched, so a
  // font first set inside `q … Q` used to survive the `Q` (g0ky.5).
  return { ...rest, font: st.font, fontKey: st.fontKey };
}

function newState(): TextState {
  return { tm: IDENTITY, tlm: IDENTITY, fontSize: 0, charSp: 0, wordSp: 0, hscale: 1, leading: 0, rise: 0, renderMode: 0 };
}

/** Source-bound editors fingerprint the decoded bytes used for each Form
 * invocation. Ordinary ContentVisitor implementations ignore the extra argument. */
type SourceVisitor = Omit<ContentVisitor, 'enterForm'> & {
  enterForm?(name: string, stream: PdfStream, addr: ContentAddr, bytes: Uint8Array): () => void;
};

interface Ctx {
  doc: Document;
  visitor: SourceVisitor;
  observeOperator?: OperatorObserver;
  /** An audit must fail at the configured form limit instead of silently truncating. */
  auditFormDepth?: boolean;
  pathControlHull?: boolean;
  /** Match structure references belonging to the page's MCID namespace. */
  pageMcidsOnly?: boolean;
  /** The `Do` operators that drew the form being walked, outermost first;
   *  undefined in page content (g0ky.5). */
  drawnBy?: readonly ContentAddr[];
  fontCache: Map<PdfDict, TextFont>;
  /** The `maxContentTokens` count for this WHOLE walk — page content and every
   *  form it reaches — rather than for each stream parsed (`ibzo.8`). */
  tokens: ContentTokenBudget;
  /** Optional-content visibility, present only when the caller asked to skip
   *  hidden content AND the document declares an `/OCProperties`. */
  oc?: OcVisibility;
}

/**
 * How a content walk treats optional content.
 *
 * **`skipHidden` defaults to FALSE — today's behaviour — and that direction is
 * the safety property.** `visitContent` has consumers that must see everything
 * the file holds whatever a configuration says: `redact.ts` removes it,
 * `inlineimage.ts` removes it, `structwrite.ts` marks it and
 * `structvalidate.ts` audits it. A walker that skipped by default would make
 * `RedactText` silently remove LESS than it was asked to, and would hand the
 * same trap to the next consumer somebody adds. Read APIs opt in instead, and
 * flip the polarity at their own public boundary (`ExtractOptions.includeHidden`).
 */
export interface ContentWalkOptions { skipHidden?: boolean }

/**
 * What a read API should report about optional content.
 *
 * **The public default is the OPPOSITE of the walker's**, and the flip happens
 * here and nowhere else. A read API answers "what does this page SHOW", so it
 * skips content the document's default configuration hides; `includeHidden`
 * asks the other question, "what does this file CONTAIN", which is what a
 * forensic read or a redaction audit wants.
 *
 * Two names rather than one negated option because each states its own layer's
 * default honestly: `ContentWalkOptions.skipHidden` defaults to false, this
 * defaults to false, and neither reads as a double negative at its own call
 * site.
 */
export interface ExtractOptions { includeHidden?: boolean }

export interface TextReadOptions extends ExtractOptions {
  /** Infer unmapped symbolic TrueType text using explicit reference faces. Off by default. */
  glyphRecovery?: GlyphRecoveryOptions;
  /** Layout in reading order (default), content-stream order, or on a fixed-pitch grid. */
  mode?: 'reading' | 'raw' | 'grid';
  /** Include glyphs whose entire baseline advance lies in this PDF page-space rectangle. */
  rectangle?: Rect;
  /** Intersect the extraction region with the page's effective CropBox. */
  limitToPageBounds?: boolean;
  /** Read each glyph-backed marked sequence using its outermost /ActualText.
   *  Defaults to false. */
  actualText?: boolean;
}

/** The walker option a read API's `ExtractOptions` means. THE one negation. */
export function walkOpts(o: ExtractOptions | undefined): ContentWalkOptions {
  return { skipHidden: !o?.includeHidden };
}

/** Walk a page's content (all /Contents streams, then into Form XObjects),
 *  emitting glyph/image events with provenance. */
export function visitContent(
  doc: Document, page: Page, visitor: ContentVisitor, opts: ContentWalkOptions = {},
): void {
  visitPageBytes(doc, page, visitor, opts, contentStreamBytes(doc, page));
}

/** Walk the same decoded bytes captured for a source-bound read. @internal */
type OperatorObserver = (op: ContentOp, addr: ContentAddr, ctm: Matrix, resources: PdfDict | undefined) => void;
export function visitPageBytes(doc: Document, page: Page, visitor: SourceVisitor,
  opts: ContentWalkOptions & { auditFormDepth?: boolean; pageMcidsOnly?: boolean; pathControlHull?: boolean; observeOperator?: OperatorObserver }, bytes: Uint8Array[]): void {
  const ctx: Ctx = {
    doc, visitor, fontCache: new Map(), tokens: { tokens: 0 },
    observeOperator: opts.observeOperator,
    auditFormDepth: opts.auditFormDepth, pageMcidsOnly: opts.pageMcidsOnly, pathControlHull: opts.pathControlHull,
    oc: opts.skipHidden ? ocVisibilityFor(doc) : undefined,
  };
  const streams = bytes.map((bytes, i) => ({ bytes, streamIndex: i }));
  walkScope(ctx, streams, page.Resources, [], IDENTITY, 0, new Set(), page.Dict);
}

/** Walk one Form XObject's content as though `cm base` + `Do` had drawn it: the
 *  stream's own /Matrix is applied on top of `base`, and its /Resources fall
 *  back to `fallbackResources`. Deliberately the same rule as `walkScope`'s `Do`
 *  case — a second placement rule is how a form comes to be measured in one
 *  place and drawn in another.
 *
 *  This function knows nothing about annotations and must not learn:
 *  `annotappearance.ts` value-imports `placementMatrix` from this module, so
 *  importing `isAnnotVisible`/`resolveAppearance` back would close a cycle.
 *  `annotsearch.ts` owns that half.
 *
 *  **Invariant:** the `GlyphEvent.addr` on this walk is `{ path: [],
 *  streamIndex: 0 }`, which names the page's first content stream and is a lie
 *  — an /AP stream is not addressable by `ContentAddr`, whose `path` is a chain
 *  of XObject resource names descended from the page. No event from here may
 *  reach a consumer that acts on `addr`; `AnnotationMatch` carries none, and a
 *  fabricated path would throw `XObject /X not found` inside
 *  `EditableContent.cowXObject` rather than degrade. */
export function visitFormContent(
  doc: Document, stream: PdfStream, fallbackResources: PdfDict | undefined,
  base: Matrix, visitor: ContentVisitor,
): void {
  const ctx: Ctx = { doc, visitor, fontCache: new Map(), tokens: { tokens: 0 } };
  const ctm = formCtm(doc, stream, base);
  const res = resolveDict(doc, stream.dict.get('Resources')) ?? fallbackResources;
  walkScope(ctx, [{ bytes: inflateStream(stream), streamIndex: 0 }], res, [], ctm, 0, new Set(), stream.dict);
}

function formCtm(doc: Document, stream: PdfStream, parent: Matrix): Matrix {
  const array = doc.resolve(stream.dict.get('Matrix'));
  if (!isArray(array) || array.length !== 6) return parent;
  const matrix = array.map(entry => doc.resolve(entry));
  return matrix.every(n => typeof n === 'number') ? mul(matrix as Matrix, parent) : parent;
}

/** The subset of the graphics state this walker threads: the CTM, the fill
 *  colour, the converter that resolves that colour's operands, and the text
 *  state parameters (`TextGState`). */
interface GState { ctm: Matrix; fill?: Rgb; conv: ColorConverter; text: TextGState; fset?: FillState; fcs: FillCs; sset?: FillState; scs: FillCs }

/** The `cs` that selected the current fill space and the scope it was named
 *  in, so a later `sc`/`scn` records both (`GlyphEvent.fillState`). */
interface FillCs { op?: ContentOp; path: readonly string[] }

const csOp = (space: string): ContentOp => ({ operator: 'cs', operands: [name(space)] });

const cl255 = (v: number): number => Math.max(0, Math.min(255, Math.round(v * 255)));

/** Black is the PDF initial fill, so report it as absence — the fence that
 *  keeps `color` off every glyph of every existing fixture. */
const paint = (rgb: Rgb): Rgb | undefined =>
  rgb[0] === 0 && rgb[1] === 0 && rgb[2] === 0 ? undefined : rgb;

/** Resolve a `cs` operand to its converter, looking a non-device name up in
 *  /Resources /ColorSpace. Mirrors `paths.ts`'s `lookupCs`: `colorspace.ts` is
 *  the one owner of "what colour is this operand", and a second copy is how the
 *  two walkers come to disagree about one page. */
function lookupFillCs(
  doc: Document, resources: PdfDict | undefined, operand: PdfObject | undefined,
): ColorConverter {
  let csObj = operand;
  if (isName(operand) && !DEVICE_CS.has(operand.name)) {
    const csDict = resolveDict(doc, resources?.get('ColorSpace'));
    const found = csDict?.get(operand.name);
    if (found !== undefined) csObj = found;
  }
  if (csObj === undefined) return deviceGray();
  try {
    return resolveColorSpace(
      csObj as PdfObject,
      (o) => doc.resolve(o),
      (s) => inflateStream(s as Parameters<typeof inflateStream>[0]),
    );
  } catch (caught) { rethrowLimit(caught);
    // A damaged colourspace costs a colour, not the page's text.
    return deviceGray();
  }
}

const DEVICE_CS = new Set([
  'DeviceGray', 'DeviceRGB', 'DeviceCMYK', 'Pattern', 'G', 'RGB', 'CMYK',
]);

/** The marked-content string attributes a BDC may state. */
interface McProps {
  values: NonNullable<GlyphEvent['mcProps']>;
  span?: GlyphEvent['actualTextSpan'];
}

/** The marked-content string attributes in force inside this BDC: the new
 *  property list's values, falling back to the enclosing scope's.
 *
 *  Returns the SAME object when the BDC states none, so the common case
 *  allocates nothing and `mcProps` stays absent on the event. */
function inheritMcProps(
  ctx: Ctx, outer: McProps | undefined,
  operand: PdfObject | undefined, properties?: PdfDict,
): McProps | undefined {
  let d: PdfObject | undefined = operand;
  if (isName(d)) d = properties?.get(d.name);
  const props = ctx.doc.resolve(d);
  if (!isDict(props)) return outer;
  const str = (k: string): string | undefined => {
    const v = ctx.doc.resolve(props.get(k));
    return isString(v) ? decodePdfText(v.bytes) : undefined;
  };
  const ownText = str('ActualText'), ownAlt = str('Alt'), ownLang = str('Lang');
  if (ownText === undefined && ownAlt === undefined && ownLang === undefined) return outer;
  const actualText = ownText ?? outer?.values.actualText;
  const alt = ownAlt ?? outer?.values.alt;
  const lang = ownLang ?? outer?.values.lang;
  return {
    values: {
      ...(actualText !== undefined ? { actualText } : {}),
      ...(alt !== undefined ? { alt } : {}),
      ...(lang !== undefined ? { lang } : {}),
    },
    span: outer?.span ?? (ownText === undefined ? undefined : { text: ownText }),
  };
}

/** Walk one graphics-state scope (the page's content array, or a single
 *  XObject), threading text/CTM state across the given streams.
 *
 *  `inheritedMcid`/`inheritedArtifact` carry the marked-content scope open at the
 *  `Do` that invoked this XObject. A marked-content sequence must open and close
 *  within one stream, but the form's content is still drawn inside the caller's
 *  sequence, so it inherits that tagging — without this, everything inside a
 *  correctly tagged form reads as untagged. `inheritedFill` carries the fill
 *  colour for the same reason: a form drawn under a red fill draws red, and
 *  `inheritedText` the text state (`mih4`) — 8.10.1 draws a form in the
 *  graphics state at its `Do`, and 9.3.1 makes `Tc`/`Tw`/`Tz`/`TL`/`Ts`/`Tf`/
 *  `Tr` part of it. An annotation appearance passes none: it is not drawn
 *  inside the page's graphics state. */
function walkScope(
  ctx: Ctx, streams: { bytes: Uint8Array; streamIndex: number }[],
  resources: PdfDict | undefined, path: string[], baseCtm: Matrix,
  depth: number, seen: Set<PdfDict>, owner: PdfDict,
  inheritedMcid?: number, inheritedArtifact?: ContentAddr,
  inheritedFill?: Rgb, inheritedMcProps?: McProps, inheritedText?: TextGState,
  inheritedFillSet?: FillState, inheritedStrokeSet?: FillState,
): void {
  // (mih4) A form starts from the text state in force at its Do, COPIED, so
  // nothing it sets reaches back out to the caller.
  const st: TextState = { ...newState(), ...inheritedText };
  const gsStack: GState[] = [];
  let curCtm = baseCtm;
  let fill: Rgb | undefined = inheritedFill;
  let fillConv: ColorConverter = deviceGray();
  let fillSet: FillState | undefined = inheritedFillSet;
  let fillCs: FillCs = { path: [] };
  // (u3l5.9) The stroke's operators only — no colour is reported for a stroke,
  // so it needs no converter, just what re-establishes it.
  let strokeSet: FillState | undefined = inheritedStrokeSet;
  let strokeCs: FillCs = { path: [] };
  const fonts = resolveDict(ctx.doc, resources?.get('Font'));
  const xobjects = resolveDict(ctx.doc, resources?.get('XObject'));
  const properties = resolveDict(ctx.doc, resources?.get('Properties'));
  const mcidStack: (number | undefined)[] = [];
  const closes = ctx.visitor.openProperties ? new Array<(() => void) | undefined>() : undefined;
  let activeMcid: number | undefined = inheritedMcid;
  const artifactStack: (ContentAddr | undefined)[] = [];
  let artScope: ContentAddr | undefined = inheritedArtifact;
  // The inherited marked-content string attributes, a third stack of the same
  // shape as the two above. A form drawn inside a BDC carrying /Alt inherits
  // it, for the reason `inheritedMcid` is threaded.
  const mcPropsStack: (McProps | undefined)[] = [];
  let mcProps: McProps | undefined = inheritedMcProps;
  // Optional content. `ocvisible.ts` owns the nesting rule, so this walker,
  // `paths.ts`'s and `pagerender.ts`'s provably cannot disagree about which ops
  // a hidden section covers. Inert unless the caller asked to skip.
  const oc = new OcStack(ctx.oc);

  // Path construction state (page-space points).
  let lineWidth = 1;
  let subpaths: [number, number][][] = [];
  let cur: [number, number][] | undefined;
  let start: [number, number] | undefined;
  const pt = (x: number, y: number): [number, number] => apply(curCtm, x, y);
  const flushPath = (addr: ContentAddr, stroke: boolean, fill: boolean) => {
    const segs: [number, number, number, number][] = [];
    for (const sp of subpaths)
      for (let i = 1; i < sp.length; i++)
        segs.push([sp[i - 1][0], sp[i - 1][1], sp[i][0], sp[i][1]]);
    if (segs.length && ctx.visitor.path && !oc.hidden)
      ctx.visitor.path({
        addr, segments: segs, stroke, fill,
        lineWidth: stroke ? lineWidth * vscale(curCtm) : 0,
        mcid: activeMcid, artifact: artScope ? true : undefined, artifactScope: artScope,
      });
    subpaths = []; cur = undefined; start = undefined;
  };

  for (const { bytes, streamIndex } of streams) {
    const ops = parseContentStream(bytes, ctx.doc.loadLimits, ctx.tokens);
    for (let opIndex = 0; opIndex < ops.length; opIndex++) {
      const op = ops[opIndex];
      const addr: ContentAddr = { path, streamIndex, opIndex };
      ctx.observeOperator?.(op, addr, curCtm, resources);
      switch (op.operator) {
        case 'q': gsStack.push({ ctm: curCtm, fill, conv: fillConv, text: saveTextState(st), fset: fillSet, fcs: fillCs, sset: strokeSet, scs: strokeCs }); break;
        case 'Q': {
          const g = gsStack.pop();
          if (g) {
            curCtm = g.ctm; fill = g.fill; fillConv = g.conv; Object.assign(st, g.text); fillSet = g.fset; fillCs = g.fcs;
            strokeSet = g.sset; strokeCs = g.scs;
          }
          break;
        }
        case 'G': strokeSet = { ops: [op], path }; strokeCs = { op: { operator: 'CS', operands: [name('DeviceGray')] }, path: [] }; break;
        case 'RG': strokeSet = { ops: [op], path }; strokeCs = { op: { operator: 'CS', operands: [name('DeviceRGB')] }, path: [] }; break;
        case 'K': strokeSet = { ops: [op], path }; strokeCs = { op: { operator: 'CS', operands: [name('DeviceCMYK')] }, path: [] }; break;
        case 'CS': strokeCs = { op, path }; strokeSet = { ops: [op], path }; break;
        case 'SC': case 'SCN':
          strokeSet = { ops: strokeCs.op ? [strokeCs.op, op] : [op], path: strokeCs.op ? strokeCs.path : path };
          break;
        case 'cm': { const m = nums(op.operands); if (m.length === 6) curCtm = mul(m as Matrix, curCtm); break; }
        case 'w': lineWidth = num(op.operands[0]); break;
        // Fill colour only: a glyph's ink is its fill except under the
        // stroke-only text render modes, where reporting the fill costs a shade
        // rather than the glyph. Tracking the stroke too would double the
        // saved state for that one case.
        case 'g': {
          const v = cl255(num(op.operands[0])); fill = paint([v, v, v]);
          fillSet = { ops: [op], path }; fillCs = { op: csOp('DeviceGray'), path: [] }; break;
        }
        case 'rg': {
          const n = nums(op.operands);
          fill = paint([cl255(n[0] ?? 0), cl255(n[1] ?? 0), cl255(n[2] ?? 0)]);
          fillSet = { ops: [op], path }; fillCs = { op: csOp('DeviceRGB'), path: [] };
          break;
        }
        case 'k': {
          const n = nums(op.operands);
          fill = paint(cmykToRgb(n[0] ?? 0, n[1] ?? 0, n[2] ?? 0, n[3] ?? 0));
          fillSet = { ops: [op], path }; fillCs = { op: csOp('DeviceCMYK'), path: [] };
          break;
        }
        case 'cs': {
          fillConv = lookupFillCs(ctx.doc, resources, op.operands[0]);
          fill = paint(fillConv.initial());
          fillCs = { op, path }; fillSet = { ops: [op], path };
          break;
        }
        case 'sc': case 'scn': {
          // A trailing name means a pattern: there is no single colour to
          // report, so fall back to whatever components came with it.
          const comps = nums(op.operands);
          fill = paint(comps.length ? fillConv.toRgb(comps) : [0, 0, 0]);
          fillSet = { ops: fillCs.op ? [fillCs.op, op] : [op], path: fillCs.op ? fillCs.path : path };
          break;
        }
        case 'm': {
          const [x, y] = nums(op.operands);
          start = pt(x, y); cur = [start]; subpaths.push(cur); break;
        }
        case 'l': {
          const [x, y] = nums(op.operands);
          if (cur) cur.push(pt(x, y)); break;
        }
        case 'c': case 'v': case 'y': {
          // Crop bounds also need the control polygon. Other path visitors
          // use the chord between endpoints for their line-segment geometry.
          const n = nums(op.operands);
          if (cur && ctx.pathControlHull)
            for (let i = 0; i + 3 < n.length; i += 2) cur.push(pt(n[i], n[i + 1]));
          if (cur && n.length >= 2) cur.push(pt(n[n.length - 2], n[n.length - 1])); break;
        }
        case 're': {
          const [x, y, w, h] = nums(op.operands);
          const r: [number, number][] = [pt(x, y), pt(x + w, y), pt(x + w, y + h), pt(x, y + h), pt(x, y)];
          subpaths.push(r); cur = r; start = r[0]; break;
        }
        case 'h': { if (cur && start) cur.push(start); break; }
        case 'S': case 's': flushPath(addr, true, false); break;
        case 'f': case 'F': case 'f*': flushPath(addr, false, true); break;
        case 'B': case 'B*': case 'b': case 'b*': flushPath(addr, true, true); break;
        case 'n': flushPath(addr, false, false); break;
        case 'BT': st.tm = IDENTITY; st.tlm = IDENTITY; break;
        case 'ET': break;
        case 'Tc': st.charSp = num(op.operands[0]); break;
        case 'Tw': st.wordSp = num(op.operands[0]); break;
        case 'Tz': st.hscale = num(op.operands[0]) / 100 || 1; break;
        case 'TL': st.leading = num(op.operands[0]); break;
        case 'Ts': st.rise = num(op.operands[0]); break;
        case 'Tr': st.renderMode = num(op.operands[0]); break;
        case 'gs': {
          // (g0ky.5) An ExtGState's /Font [font size] sets the font exactly as
          // `Tf` does (32000-1 Table 58). No resource key names it, so
          // `fontKey` is cleared: a glyph's `tfKey` is '' for such a font.
          const g = isName(op.operands[0]) ? resolveDict(ctx.doc, resolveDict(ctx.doc, resources?.get('ExtGState'))?.get(op.operands[0].name)) : undefined;
          const spec = g ? ctx.doc.resolve(g.get('Font')) : undefined;
          const fd = isArray(spec) ? ctx.doc.resolve(spec[0]) : undefined;
          if (isArray(spec) && isDict(fd)) {
            let tf = ctx.fontCache.get(fd);
            if (!tf) { tf = new TextFont(fd, (o) => ctx.doc.resolve(o), (s) => inflateStream(s as PdfStreamLike)); ctx.fontCache.set(fd, tf); }
            st.font = tf;
            st.fontKey = undefined;
            st.fontSize = num(spec[1]);
          }
          break;
        }
        case 'Tf': {
          st.fontSize = num(op.operands[1]);
          const fname = op.operands[0];
          if (isName(fname) && fonts) {
            const fd = ctx.doc.resolve(fonts.get(fname.name));
            if (isDict(fd)) {
              let tf = ctx.fontCache.get(fd);
              if (!tf) { tf = new TextFont(fd, (o) => ctx.doc.resolve(o), (s) => inflateStream(s as PdfStreamLike)); ctx.fontCache.set(fd, tf); }
              st.font = tf;
              st.fontKey = fname.name;
            }
          }
          break;
        }
        case 'Td': { const [tx, ty] = nums(op.operands); lineMove(st, tx, ty); break; }
        case 'TD': { const [tx, ty] = nums(op.operands); st.leading = -ty; lineMove(st, tx, ty); break; }
        case 'Tm': { const m = nums(op.operands); if (m.length === 6) { st.tlm = m as Matrix; st.tm = m as Matrix; } break; }
        case 'T*': lineMove(st, 0, -st.leading); break;
        case 'Tj': emitGlyphs(ctx, st, op.operands[0], curCtm, addr, 0, activeMcid, artScope, fill, oc.hidden, mcProps, fillSet, strokeSet); break;
        case 'TJ': emitGlyphArray(ctx, st, op.operands[0], curCtm, addr, activeMcid, artScope, fill, oc.hidden, mcProps, fillSet, strokeSet); break;
        case "'": lineMove(st, 0, -st.leading); emitGlyphs(ctx, st, op.operands[0], curCtm, addr, 0, activeMcid, artScope, fill, oc.hidden, mcProps, fillSet, strokeSet); break;
        case '"': {
          st.wordSp = num(op.operands[0]); st.charSp = num(op.operands[1]);
          lineMove(st, 0, -st.leading); emitGlyphs(ctx, st, op.operands[2], curCtm, addr, 0, activeMcid, artScope, fill, oc.hidden, mcProps, fillSet, strokeSet); break;
        }
        case 'BMC':
          closes?.push(undefined);
          mcidStack.push(activeMcid); artifactStack.push(artScope);
          mcPropsStack.push(mcProps); oc.bmc();
          if (isArtifactTag(op.operands[0]))
            artScope = openArtifact(ctx, addr, undefined, properties, artScope);
          break;
        case 'BDC': {
          if (closes) {
            const operand = op.operands[1];
            const props = ctx.doc.resolve(isName(operand) ? properties?.get(operand.name) : operand);
            closes.push(isDict(props) ? ctx.visitor.openProperties!(addr, props, owner) : undefined);
          }
          mcidStack.push(activeMcid); artifactStack.push(artScope);
          mcPropsStack.push(mcProps);
          mcProps = inheritMcProps(ctx, mcProps, op.operands[1], properties);
          oc.bdc(op.operands[0], op.operands[1], properties);
          if (isArtifactTag(op.operands[0]))
            artScope = openArtifact(ctx, addr, op.operands[1], properties, artScope);
          const m = mcidFromProps(ctx.doc, properties, op.operands[1]);
          // A Form has its own MCID namespace. A page-level content item
          // around its Do owns the painted Form, including nested Forms.
          if (m !== undefined && (!ctx.pageMcidsOnly || depth === 0)) {
            activeMcid = m;
            if (ctx.visitor.marked) {
              const tagOp = op.operands[0];
              let d: PdfObject | undefined = op.operands[1];
              if (isName(d)) d = properties?.get(d.name);
              const props = ctx.doc.resolve(d);
              ctx.visitor.marked({
                addr, mcid: m,
                tag: isName(tagOp) ? tagOp.name : '',
                properties: isDict(props) ? props : undefined,
              });
            }
          }
          break;
        }
        case 'EMC':
          closes?.pop()?.();
          if (mcidStack.length) activeMcid = mcidStack.pop();
          if (artifactStack.length) artScope = artifactStack.pop();
          if (mcPropsStack.length) mcProps = mcPropsStack.pop();
          oc.emc();
          break;
        case 'BI': if (op.inlineImage && !oc.hidden) emitImage(ctx, curCtm, addr, 'inline', activeMcid, artScope, undefined, op.inlineImage); break;
        case 'Do': {
          const xn = op.operands[0];
          if (!isName(xn) || !xobjects) break;
          const xo = ctx.doc.resolve(xobjects.get(xn.name));
          if (!isStream(xo)) break;
          // One gate for both subtypes, as `pagerender.ts`'s `Do` is: an /OC on
          // the XObject DICTIONARY is the half this library itself WRITES
          // (AddImage({ layer }), AddBarcode({ layer }), ImageInfo.Replace), so
          // without it extraction reports an image our own renderer skips.
          // A hidden FORM is skipped outright rather than walked with a flag —
          // equivalent, since the child scope draws nothing that escapes it.
          if (oc.hidden || !ocVisible(ctx.oc, xo.dict.get('OC'))) break;
          if (isImageXObject(ctx.doc, xo.dict)) { emitImage(ctx, curCtm, addr, 'xobject', activeMcid, artScope, xo); break; }
          if (isFormXObject(ctx.doc, xo.dict) && !seen.has(xo.dict)) {
            if (ctx.auditFormDepth) ctx.doc.loadLimits.enforce('maxNestingDepth', depth + 1, 'image placement form');
            else if (depth >= MAX_XOBJECT_DEPTH) break;
            seen.add(xo.dict);
            const childCtm = formCtm(ctx.doc, xo, curCtm);
            const childRes = resolveDict(ctx.doc, xo.dict.get('Resources')) ?? resources;
            const outer = ctx.drawnBy;
            ctx.drawnBy = [...(outer ?? []), addr];
            const formBytes = inflateStream(xo);
            const leave = ctx.visitor.enterForm?.(xn.name, xo, addr, formBytes);
            walkScope(ctx, [{ bytes: formBytes, streamIndex: 0 }],
              childRes, [...path, xn.name], childCtm, depth + 1, seen, xo.dict,
              activeMcid, artScope, fill, mcProps, saveTextState(st), fillSet, strokeSet);
            leave?.();
            ctx.drawnBy = outer;
            seen.delete(xo.dict);
          }
          break;
        }
      }
    }
  }
  // An unterminated sequence still encloses the ink up to this scope's end.
  while (closes?.length) closes.pop()?.();
}

/** Structural shape inflateStream expects (a PdfStream). */
type PdfStreamLike = Parameters<typeof inflateStream>[0];

/** The inflated bytes of each /Contents stream, in order. */
export function contentStreamBytes(doc: Document, page: Page): Uint8Array[] {
  return decodePageContentStreams(pageContentStreams(doc, page));
}

function lineMove(st: TextState, tx: number, ty: number): void {
  st.tlm = mul(translate(tx, ty), st.tlm);
  st.tm = st.tlm;
}

/** Emit one glyph event per code in a show string, advancing the text matrix.
 *
 *  **`hidden` suppresses the EVENT and never the ADVANCE**, which is the whole
 *  reason optional content is gated here rather than around the call. A show
 *  operator occupies its width whether or not anybody sees it, so skipping the
 *  call outright would leave the pen where the hidden run began and misplace
 *  every visible glyph after it in the same text object — a quad that is wrong
 *  rather than absent, which is worse than the defect being fixed. */
function emitGlyphs(ctx: Ctx, st: TextState, strObj: PdfObject, ctm: Matrix, addr: ContentAddr, elementIndex: number, mcid?: number, artScope?: ContentAddr, fill?: Rgb, hidden?: boolean, mcProps?: McProps, fillSet?: FillState, strokeSet?: FillState): void {
  if (!isString(strObj) || !st.font) return;
  for (const g of st.font.decodeGlyphs(strObj.bytes)) {
    const startTm = st.tm;
    const [dx, dy] = glyphDisplacement(g, st.fontSize, st.charSp, st.wordSp, st.hscale);
    st.tm = mul(translate(dx, dy), st.tm);
    const startComb = mul(startTm, ctm);
    const [x, y] = apply(startComb, 0, st.rise);
    const [endX, endY] = apply(mul(st.tm, ctm), 0, st.rise);
    const size = st.fontSize * vscale(startComb);
    // Glyph-space advance along the writing direction (hscale divided out).
    const spacing = st.charSp + (g.isWordSpace ? st.wordSp : 0);
    const advance = st.fontSize !== 0
      ? (g.vertical ? g.vertical.w1 : g.width) + spacing / st.fontSize
      : 0;
    const angle = Math.atan2(startComb[1], startComb[0]);
    // Vertically, the pen sits at the glyph's *vertical origin* — top centre of
    // the cell — so the box runs down to the next pen position and half an em
    // either side, rather than up from a baseline. Min/max rather than assuming
    // the sign, since nothing stops a font from declaring a positive w1.
    const quad: [number, number, number, number] = g.vertical
      ? [x - size / 2, Math.min(y, endY), x + size / 2, Math.max(y, endY)]
      : [x, y, endX, y + size];
    if (hidden) continue;
    ctx.visitor.glyph?.({
      addr, font: st.font, quad, text: g.text,
      fontSize: size, angle, penEnd: [endX, endY], elementIndex, byteStart: g.byteStart, byteLen: g.byteLen, advance, mcid,
      artifact: artScope ? true : undefined,
      artifactScope: artScope,
      vertical: g.vertical ? true : undefined,
      color: fill,
      code: g.code, cid: g.cid,
      tfKey: st.fontKey ?? '', tfSize: st.fontSize,
      charSpacing: st.charSp, wordSpacing: st.wordSp, hscale: st.hscale,
      tm: startTm, tlm: st.tlm, ctm,
      ...(st.renderMode !== 0 ? { renderMode: st.renderMode } : {}),
      ...(mcProps !== undefined ? { mcProps: mcProps.values } : {}),
      ...(mcProps?.span ? { actualTextSpan: mcProps.span } : {}),
      ...(ctx.drawnBy !== undefined ? { drawnBy: ctx.drawnBy } : {}),
      ...(fillSet !== undefined ? { fillState: fillSet } : {}),
      ...(strokeSet !== undefined ? { strokeState: strokeSet } : {}),
    });
  }
}

/** Handle a TJ array: strings emit glyphs, numbers shift the text matrix. */
function emitGlyphArray(ctx: Ctx, st: TextState, arrObj: PdfObject, ctm: Matrix, addr: ContentAddr, mcid?: number, artScope?: ContentAddr, fill?: Rgb, hidden?: boolean, mcProps?: McProps, fillSet?: FillState, strokeSet?: FillState): void {
  if (!isArray(arrObj) || !st.font) return;
  arrObj.forEach((el, idx) => {
    if (isString(el)) emitGlyphs(ctx, st, el, ctm, addr, idx, mcid, artScope, fill, hidden, mcProps, fillSet, strokeSet);
    else if (typeof el === 'number') {
      const [dx, dy] = tjShift(el, st.fontSize, st.hscale, st.font!.wmode === 1);
      st.tm = mul(translate(dx, dy), st.tm);
    }
  });
}

/** Emit an image-placement event for the unit square under the current CTM. */
function emitImage(ctx: Ctx, ctm: Matrix, addr: ContentAddr, kind: 'xobject' | 'inline', mcid?: number, artScope?: ContentAddr, stream?: PdfStream, inline?: ContentOp['inlineImage']): void {
  if (!ctx.visitor.image) return;
  ctx.visitor.image({
    addr, quad: bboxOfUnitSquare(ctm), ctm, kind, stream, mcid,
    artifact: artScope ? true : undefined, artifactScope: artScope,
  }, inline);
}

function bboxOfUnitSquare(ctm: Matrix): [number, number, number, number] {
  const pts = [apply(ctm, 0, 0), apply(ctm, 1, 0), apply(ctm, 1, 1), apply(ctm, 0, 1)];
  const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** A page-space rectangle [x0,y0,x1,y1] (corners in any order). */
export type Rect = [number, number, number, number];

/** Glyph and image events intersecting a set of regions. */
export interface RegionHits { glyphs: GlyphEvent[]; images: ImageEvent[]; }

function norm(r: Rect): Rect {
  return [Math.min(r[0], r[2]), Math.min(r[1], r[3]), Math.max(r[0], r[2]), Math.max(r[1], r[3])];
}
function intersects(a: Rect, b: Rect): boolean {
  return a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
}

/** Collect the glyph/image events whose device-space box intersects any `rects`. */
export function mapRegions(
  doc: Document, page: Page, rects: Rect[], opts?: ContentWalkOptions,
): RegionHits {
  const rs = rects.map(norm);
  const glyphs: GlyphEvent[] = [];
  const images: ImageEvent[] = [];
  visitContent(doc, page, {
    glyph: (e) => { if (rs.some((r) => intersects(e.quad, r))) glyphs.push(e); },
    image: (e) => { if (rs.some((r) => intersects(e.quad, r))) images.push(e); },
  }, opts);
  return { glyphs, images };
}

/** A positioned text run sharing one font, size, and baseline — the public unit
 *  of structured extraction (`Page.GetTextFragments`). */
export interface TextFragment {
  /** The fragment's decoded text (includes any literal space glyphs). */
  text: string;
  /** Page-space axis box [x0,y0,x1,y1]: x from the pen span, y baseline..baseline+size. */
  quad: [number, number, number, number];
  /** Effective font size in page units. */
  fontSize: number;
  /** The producing font's /BaseFont name, or undefined if the font has none. */
  fontName?: string;
  /** True when the producing font declares itself bold / italic (see
   *  `fontStyleOf`, the single owner of that question).
   *
   *  Absent rather than false, so a fragment gains no key when the answer is
   *  "no" — a fragment is compared and snapshotted in several tests, and a key
   *  that is always present moves output unrelated to emphasis. */
  bold?: boolean;
  italic?: boolean;
  /** Baseline angle in radians; absent when horizontal. */
  angle?: number;
  /** True when the run is set vertically (`/WMode 1`): it reads top-to-bottom
   *  within `quad`, and its column orders right-to-left against its siblings. */
  vertical?: boolean;
  /** Set when this run reads as a sub- or superscript of its own line.
   *
   *  Absent for ordinary text, which is every fragment in the existing
   *  snapshots — the fence `bold`/`italic` set. *Derived*, never declared: a PDF
   *  states no such thing, so see `markScriptLevel` for exactly what evidence
   *  earns the label. */
  script?: 'sub' | 'super';
}

/** Walk a page's content and group consecutive glyphs that share a font, size,
 *  and baseline (with no large horizontal gap) into positioned fragments, in
 *  content order. The thin positioned counterpart to `extractText`. */
/** Group consecutive glyph events sharing font, size, baseline angle, and
 *  baseline (with no large horizontal gap) into positioned fragments. */
export function fragmentsFromGlyphs(glyphs: GlyphEvent[]): TextFragment[] {
  return buildFragments(glyphs);
}

/** `fragmentsFromGlyphs`, optionally recording which input glyphs each fragment
 *  consumed: `spans[i]` is the [from, to) range of `glyphs` behind `out[i]`.
 *
 *  A fragment always consumes a CONTIGUOUS run of the input — the builder is a
 *  single forward pass that either extends the open fragment or flushes it — so
 *  a pair of indices is the whole of the provenance. Recording it here rather
 *  than re-deriving it outside is what keeps `scriptByGlyph` from owning a
 *  second copy of the merge rule. */
export function buildFragments(glyphs: GlyphEvent[], spans?: [number, number][]): TextFragment[] {
  const out: TextFragment[] = [];
  type Cur = TextFragment & {
    font: TextFont; end: number; line: number; angle: number; vert: boolean; from: number;
  };
  let cur: Cur | undefined;
  let at = 0;                       // index of the glyph being consumed
  const flush = () => {
    if (!cur) return;
    if (spans) spans.push([cur.from, at]);
    const { font, end, line, angle, vert, from, ...rest } = cur;
    const frag = Math.abs(angle) > 1e-6 ? { ...rest, angle } : rest;
    // `cur` is accumulated per font, so the style is constant across the
    // fragment being flushed — the run granularity emphasis needs is already
    // here, and no extra split is required.
    const styled = {
      ...frag,
      ...(font.bold ? { bold: true } : {}),
      ...(font.italic ? { italic: true } : {}),
    };
    out.push(vert ? { ...styled, vertical: true } : styled);
    cur = undefined;
  };
  for (let i = 0; i < glyphs.length; i++) {
    const e = glyphs[i];
    at = i;                         // where a flush from the else branch ends
    if (!e.text) continue;
    const [x0, y0, x1, y1] = e.quad;
    const vert = e.vertical === true;
    // A fragment runs along its own writing direction: horizontally it is one
    // baseline with x continuing, vertically one column with y descending.
    // `k.line` and `k.start`/`k.end` are the same reoriented coordinates the
    // line layout uses, so the two agree on what "the next glyph along" means.
    const k = axisKeys(runFromGlyph(e));
    const sameStyle = cur
      && cur.vert === vert
      && cur.font === e.font
      && Math.abs(cur.fontSize - e.fontSize) < 0.01
      && Math.abs(cur.angle - e.angle) < 0.01
      && Math.abs(cur.line - k.line) <= Math.max(2, 0.5 * e.fontSize)
      && Math.abs(k.start - cur.end) <= 0.5 * e.fontSize;
    if (cur && sameStyle) {
      // **Invariant (567g):** a word gap made by a kern or a `Td` rather than a
      // space glyph is still a word gap. The merge tolerance (half an em) is
      // wider than a word space, so without this two words drawn with no
      // space character between them read as one in every fragment-based
      // API. The rule is `layoutLines`' own — over a quarter em, no space
      // either side — so a fragment's text agrees with `GetText`.
      if (k.start - cur.end > 0.25 * e.fontSize && !cur.text.endsWith(' ') && !e.text.startsWith(' ')) cur.text += ' ';
      cur.text += e.text;
      // A column grows *downward*, so its box extends at quad[1]; a horizontal
      // line's origin corner is left where the first glyph put it, exactly as
      // before, rather than being re-derived per glyph.
      if (vert) {
        cur.quad[0] = Math.min(cur.quad[0], x0);
        cur.quad[1] = Math.min(cur.quad[1], y0);
      }
      cur.quad[2] = Math.max(cur.quad[2], x1);
      cur.quad[3] = Math.max(cur.quad[3], y1);
      cur.end = k.end;
    } else {
      flush();
      cur = {
        text: e.text, quad: [x0, y0, x1, y1], fontSize: e.fontSize,
        fontName: e.font.name, font: e.font, end: k.end, line: k.line,
        angle: e.angle, vert, from: i,
      };
    }
  }
  at = glyphs.length;
  flush();
  markScriptLevel(out);
  return out;
}

/** A script run is materially smaller than its line's body size. Real
 *  superscripts sit at 0.58-0.75em; 0.85 leaves headroom without catching a
 *  9.5pt run beside a 10pt one. */
const SCRIPT_MAX_SIZE_RATIO = 0.85;
/** ...and its baseline has materially moved, as a fraction of the body size. */
const SCRIPT_MIN_SHIFT_EM = 0.1;

/** Label each fragment that reads as a sub- or superscript of its own line.
 *
 *  A PDF declares no such thing, so this is derived from two pieces of evidence
 *  that must BOTH hold: the fragment is materially smaller than its line's
 *  dominant size, and its baseline is materially shifted from the baseline of
 *  the fragments at that size. The sign of the shift picks super from sub.
 *
 *  **Invariant:** both conditions are required, and they exclude different
 *  things. Without the size test, GPOS positioning is labelled a script — mark
 *  attachment and cursive joining raise a glyph at an unchanged size, and
 *  `otemit.ts` emits exactly that as a `Ts` for shaped Arabic and Devanagari, so
 *  this library would mislabel its own output. Without the shift test, any
 *  smaller inline run qualifies — small caps, a smaller label.
 *
 *  **Invariant:** the reference baseline comes from the dominant-size fragments,
 *  never from the line's bounding box. A subscript drags that box down, so the
 *  box's own edge measures the shift as zero and nothing is ever marked.
 *
 *  **Invariant:** the rule is producer-agnostic — it reads position and size,
 *  not `Ts`. Many producers write a superscript by moving the text matrix with
 *  no text rise at all, and a `Ts`-based rule sees nothing on those pages.
 *
 *  Vertical runs are skipped: `axisKeys` flips both axes for them, so a
 *  cross-axis offset is horizontal there and means something else.
 *
 *  A lone raised run with no larger text on its line is NOT marked — its own
 *  size is the dominant one, so there is no drop to measure. Precision over
 *  recall, the trade `docinfer.ts` makes with single-item lists. */
export function markScriptLevel(frags: TextFragment[]): void {
  // Group into lines by baseline proximity. The tolerance keys off the LARGER
  // of the two sizes: a 6pt script's own half-em would split it off from the
  // 10pt text it belongs to, which is the very association being measured.
  let line: TextFragment[] = [];
  const flushLine = () => { if (line.length > 1) scriptsInLine(line); line = []; };
  for (const frag of frags) {
    if (frag.vertical) { flushLine(); continue; }
    const prev = line[line.length - 1];
    if (prev) {
      const tol = Math.max(2, 0.5 * Math.max(prev.fontSize, frag.fontSize));
      if (Math.abs(frag.quad[1] - prev.quad[1]) > tol) flushLine();
    }
    line.push(frag);
  }
  flushLine();
}

/** Label the scripts within one line of two or more fragments. */
function scriptsInLine(line: TextFragment[]): void {
  const dominant = dominantFragmentSize(line);
  if (dominant <= 0) return;
  const body = line.filter((x) => roundSize(x.fontSize) === dominant);
  if (body.length === 0) return;
  // The body baseline, weighted by characters, so one stray body-size glyph
  // cannot move the reference.
  let weighted = 0, chars = 0;
  for (const x of body) { weighted += x.quad[1] * x.text.length; chars += x.text.length; }
  if (chars === 0) return;
  const baseline = weighted / chars;

  for (const frag of line) {
    if (frag.fontSize > dominant * SCRIPT_MAX_SIZE_RATIO) continue;
    const shift = frag.quad[1] - baseline;
    if (Math.abs(shift) < dominant * SCRIPT_MIN_SHIFT_EM) continue;
    frag.script = shift > 0 ? 'super' : 'sub';
  }
}

/** Label each glyph with the sub/superscript its own LINE makes it, through the
 *  same fragment assembly and `markScriptLevel` every other consumer uses.
 *
 *  **Invariant:** this exists so that "is this a script" keeps ONE owner, the
 *  rule `fontStyleOf` already sets for emphasis. The tagged path
 *  (`struct.ts`'s `styledRuns`) classifies from a single MCID's glyphs, which
 *  have no line context at all — a `/Span` around a footnote marker contains
 *  nothing but the marker, so its own size would be the dominant one and the
 *  detection would correctly refuse to mark anything. Feeding `markScriptLevel`
 *  a whole page and looking the answer up per glyph is what makes the tagged
 *  answer equal the untagged one, rather than a second rule that approximates
 *  it.
 *
 *  Keyed by `GlyphEvent` identity, so a caller that has grouped the same events
 *  some other way (by MCID, say) can still ask about any of them.
 *
 *  Pass every glyph the page draws, not a subset: a line is a visual fact, not
 *  a structural one, and the dominant size it is measured against has to be the
 *  one a reader sees. */
export function scriptByGlyph(glyphs: GlyphEvent[]): Map<GlyphEvent, 'sub' | 'super'> {
  const spans: [number, number][] = [];
  const frags = buildFragments(glyphs, spans);
  const out = new Map<GlyphEvent, 'sub' | 'super'>();
  for (let i = 0; i < frags.length; i++) {
    const script = frags[i].script;
    if (!script) continue;
    const [from, to] = spans[i];
    for (let j = from; j < to; j++) {
      if (glyphs[j].text) out.set(glyphs[j], script);
    }
  }
  return out;
}

/** Walk a page's content and group consecutive glyphs into positioned fragments,
 *  in content order. The thin positioned counterpart to `extractText`. */
export function extractFragments(
  doc: Document, page: Page, opts?: ExtractOptions, include?: (g: GlyphEvent) => boolean,
): TextFragment[] {
  const glyphs: GlyphEvent[] = [];
  visitContent(doc, page, { glyph: (e) => {
    if (!include || include(e)) glyphs.push(e);
  } }, walkOpts(opts));
  return fragmentsFromGlyphs(glyphs);
}

/** A run of fragments sharing one baseline, ordered left-to-right. */
/** A half-open range of a line's `text` sharing one emphasis. */
export interface StyleSpan {
  start: number; end: number; bold?: boolean; italic?: boolean;
  /** Sub/superscript over this range, absent for ordinary text. See
   *  `markScriptLevel` for what earns the label. */
  script?: 'sub' | 'super';
}

export interface TextLine {
  text: string;
  /** Page-space bounding box [x0,y0,x1,y1] of the line's fragments. */
  quad: [number, number, number, number];
  fragments: TextFragment[];
  /** Where the emphasis changes along `text`, or absent when nothing on the
   *  line is bold or italic — which is every line in the existing snapshots.
   *
   *  **Invariant:** these offsets are recorded WHERE `text` IS BUILT, never
   *  re-derived from `fragments` afterwards. The assembly inserts a synthesized
   *  space wherever two fragments sit apart, so a later walk of `fragments`
   *  cannot reconstruct the offsets — the same reason `splitLineLinks` only ever
   *  slices `text` rather than rebuilding it. A synthesized space belongs to no
   *  span, which is right: it is a separator, not a glyph anyone emphasized. */
  styles?: StyleSpan[];
}

/** A paragraph-like cluster of consecutive lines, ordered top-to-bottom. */
export interface TextBlock {
  /** The block's lines joined with '\n'. */
  text: string;
  /** Page-space bounding box [x0,y0,x1,y1] of the block's lines. */
  quad: [number, number, number, number];
  lines: TextLine[];
}

/** Rebuild a paragraph-like block after a semantic boundary splits its lines. */
export function blockFromLines(lines: TextLine[]): TextBlock {
  return { text: lines.map(l => l.text).join('\n'), quad: bbox(lines.map(l => l.quad)), lines };
}

function bbox(quads: [number, number, number, number][]): [number, number, number, number] {
  return [
    Math.min(...quads.map((q) => q[0])), Math.min(...quads.map((q) => q[1])),
    Math.max(...quads.map((q) => q[2])), Math.max(...quads.map((q) => q[3])),
  ];
}

/** For each line, top to bottom, the index of the paragraph-like block it
 *  belongs to: a new block starts at a baseline drop over 1.6 line heights or
 *  a left-edge shift over 2. The ONE rule `extractStructured` and
 *  `ReplaceText({ adjust: 'reflow' })` share, so the two cannot disagree about
 *  what a paragraph is. */
export function groupLineBlocks(lines: readonly { quad: [number, number, number, number] }[]): number[] {
  const out: number[] = [];
  let block = 0;
  for (let i = 0; i < lines.length; i++) {
    if (i > 0) {
      const prev = lines[i - 1].quad, line = lines[i].quad;
      const size = Math.max(prev[3] - prev[1], line[3] - line[1]) || 1;
      const gap = prev[1] - line[1];
      const indent = Math.abs(line[0] - prev[0]);
      if (gap > 1.6 * size || indent > 2 * size) block++;
    }
    out.push(block);
  }
  return out;
}

/** Assemble positioned fragments into lines (by baseline) and paragraph-like
 *  blocks (by vertical gap and left-edge alignment), ordered top-to-bottom. */
export function extractStructured(
  doc: Document, page: Page, opts?: ExtractOptions, include?: (g: GlyphEvent) => boolean,
): TextBlock[] {
  return blocksFromFragments(extractFragments(doc, page, opts, include));
}

/** Assemble fragments already restricted to one page or column. @internal */
export function blocksFromFragments(frags: TextFragment[]): TextBlock[] {
  if (frags.length === 0) return [];

  // Group fragments into lines by baseline (PDF Y up: larger Y first).
  const sorted = [...frags].sort((a, b) => (b.quad[1] - a.quad[1]) || (a.quad[0] - b.quad[0]));
  const lines: TextLine[] = [];
  let bucket: TextFragment[] = [];
  let lineY = sorted[0].quad[1];
  let lineSize = sorted[0].fontSize;
  const closeLine = () => {
    if (bucket.length === 0) return;
    bucket.sort((a, b) => a.quad[0] - b.quad[0]);
    let text = '';
    let prevEndX: number | undefined;
    const styles: StyleSpan[] = [];
    for (const f of bucket) {
      if (prevEndX !== undefined && f.quad[0] - prevEndX > 0.25 * f.fontSize
          && !text.endsWith(' ') && !f.text.startsWith(' ')) text += ' ';
      const start = text.length;
      text += f.text;
      prevEndX = f.quad[2];
      // Extend the open span when the emphasis has not changed, so a line set
      // in one face yields one span rather than one per fragment.
      const prev = styles[styles.length - 1];
      if (prev && prev.end === start && !!prev.bold === !!f.bold && !!prev.italic === !!f.italic
          && prev.script === f.script) {
        prev.end = text.length;
      } else {
        styles.push({
          start, end: text.length,
          ...(f.bold ? { bold: true } : {}), ...(f.italic ? { italic: true } : {}),
          ...(f.script ? { script: f.script } : {}),
        });
      }
    }
    const line: TextLine = { text, quad: bbox(bucket.map((f) => f.quad)), fragments: bucket };
    // Absent when nothing is emphasized, which is every line in the existing
    // snapshots — so a page that was never bold gains no key at all.
    if (styles.some((s) => s.bold || s.italic || s.script)) line.styles = styles;
    lines.push(line);
    bucket = [];
  };
  for (const f of sorted) {
    const tol = Math.max(2, 0.5 * f.fontSize);
    if (bucket.length > 0 && Math.abs(f.quad[1] - lineY) > tol) closeLine();
    if (bucket.length === 0) { lineY = f.quad[1]; lineSize = f.fontSize; }
    bucket.push(f);
    lineSize = Math.max(lineSize, f.fontSize);
  }
  closeLine();

  const blockOf = groupLineBlocks(lines);
  const blocks: TextBlock[] = [];
  for (let i = 0; i < lines.length;) {
    let j = i;
    while (j < lines.length && blockOf[j] === blockOf[i]) j++;
    const group = lines.slice(i, j);
    blocks.push(blockFromLines(group));
    i = j;
  }
  return blocks;
}

/** Glyphs behind one semantic unit, with their physical reading positions. */
export type TextSource = { glyph: GlyphEvent; line: number; offset: number }[];

/** Lay out the painted glyphs first. A replacement consumes its span's inferred
 *  spaces and line breaks, but its search geometry still covers every line.
 *  All UTF-16 units of a replacement share one source. */
export function actualTextLayout(
  doc: Document, page: Page, opts: TextReadOptions, accepts?: (g: GlyphEvent) => boolean,
): { text: string; refs: (TextSource | undefined)[] } {
  const runs = readGlyphs(doc, page, opts, true, accepts).map(g => {
    const run = runFromGlyph(g, g);
    // Keep even unmapped glyphs and painted whitespace in the physical layout.
    if (g.actualTextSpan) run.text = '\uFFFC';
    return run;
  });
  const physical = layoutLines(runs);
  const sources = new Map<NonNullable<GlyphEvent['actualTextSpan']>, TextSource>();
  const parts: string[] = [];
  const refs: (TextSource | undefined)[] = [];
  let line = 0, pendingSpace = false;
  let previous: GlyphEvent | undefined;
  let source: TextSource | undefined;
  for (let i = 0; i < physical.text.length; i++) {
    const g = physical.refs[i];
    const ch = physical.text[i];
    if (!g) {
      if (ch === '\n') line++;
      // Only separators between members of the same replacement disappear.
      const before = physical.refs[i - 1]?.actualTextSpan;
      if (before && before === physical.refs[i + 1]?.actualTextSpan) continue;
      if (ch === '\n') {
        parts.push(ch);
        refs.push(undefined);
        pendingSpace = false;
      } else pendingSpace = true;
      continue;
    }
    const span = g.actualTextSpan;
    const known = span && sources.get(span);
    if (g !== previous) {
      source = known ?? [];
      if (span && !known) sources.set(span, source);
      source.push({ glyph: g, line, offset: i });
    }
    previous = g;
    const value = span ? (known ? '' : span.text) : ch;
    if (value) {
      const last = parts[parts.length - 1];
      if (pendingSpace && last && !last.endsWith(' ') && !last.endsWith('\n') && !value.startsWith(' ')) {
        parts.push(' ');
        refs.push(undefined);
      }
      parts.push(value);
      for (let u = 0; u < value.length; u++) refs.push(source);
      pendingSpace = false;
    }
  }
  return { text: parts.join(''), refs };
}

/** Walk a page's content, collect positioned runs, assemble into text. */
export function extractText(doc: Document, page: Page, opts?: TextReadOptions): string {
  const clip = textClip(page, opts);
  if (opts?.mode === 'raw' || opts?.mode === 'grid') {
    const glyphs = readGlyphs(doc, page, opts, !!opts.actualText, clip);
    return spatialText(glyphs, opts.mode, !!opts.actualText);
  }
  if (opts?.actualText) return actualTextLayout(doc, page, opts, clip).text;
  if (opts?.glyphRecovery)
    return assembleLines(readGlyphs(doc, page, opts, false, clip).map(g => runFromGlyph(g)));
  const runs: Run[] = [];
  visitContent(doc, page, { glyph(g) {
    if (g.text && (!clip || clip(g))) runs.push(runFromGlyph(g));
  } }, walkOpts(opts));
  return assembleLines(runs);
}

function textClip(page: Page, opts?: TextReadOptions): ((g: GlyphEvent) => boolean) | undefined {
  if (!opts?.rectangle && !opts?.limitToPageBounds) return;
  const box = opts.limitToPageBounds ? page.CropBox : [-Infinity, -Infinity, Infinity, Infinity];
  const rect = opts.rectangle ?? box;
  const left = Math.max(Math.min(box[0], box[2]), Math.min(rect[0], rect[2]));
  const bottom = Math.max(Math.min(box[1], box[3]), Math.min(rect[1], rect[3]));
  const right = Math.min(Math.max(box[0], box[2]), Math.max(rect[0], rect[2]));
  const top = Math.min(Math.max(box[1], box[3]), Math.max(rect[1], rect[3]));
  if (left > right || bottom > top) return () => false;
  // Match the reference's hundredth-point allowance for matrix and advance rounding.
  const inside = (x: number, y: number) => left - 0.01 <= x && x <= right + 0.01 && bottom - 0.01 <= y && y <= top + 0.01;
  return g => {
    const [endX, endY] = g.penEnd;
    if (!inside(endX, endY)) return false;
    if (!g.vertical) return inside(g.quad[0], g.quad[1]);
    // The vertical cell is centred on the starting pen, and spans both pen Ys.
    const [x0, y0, x1, y1] = g.quad;
    return inside((x0 + x1) / 2, endY === y0 ? y1 : y0);
  };
}

/** @internal Page-local read events. Edits and rendering use the unmodified content walk. */
export function readGlyphs(doc: Document, page: Page, opts: TextReadOptions, semantic: boolean,
  accepts?: (g: GlyphEvent) => boolean): GlyphEvent[] {
  const glyphs: GlyphEvent[] = [];
  const excluded = new Set<NonNullable<GlyphEvent['actualTextSpan']>>();
  visitContent(doc, page, { glyph(g) {
    const span = semantic && g.actualTextSpan;
    if (accepts && !accepts(g)) {
      if (span) excluded.add(span);
    } else if (span || g.text || opts.glyphRecovery) glyphs.push(g);
  } }, walkOpts(opts));
  if (opts.glyphRecovery) {
    recoverGlyphs(doc, glyphs, opts.glyphRecovery, semantic);
    return glyphs.filter(g => semantic && g.actualTextSpan ? !excluded.has(g.actualTextSpan) : !!g.text);
  }
  return excluded.size ? glyphs.filter(g => !g.actualTextSpan || !excluded.has(g.actualTextSpan)) : glyphs;
}

function rawRows(glyphs: GlyphEvent[]): GlyphEvent[][] {
  const rows: GlyphEvent[][] = [[]];
  let previous: Run | undefined;
  for (const g of glyphs) {
    const run = runFromGlyph(g);
    if (previous && (Math.abs(axisKeys(run).line - axisKeys(previous).line) > 0.5 * (run.size || 12) ||
        previous.vertical !== run.vertical || Math.abs((run.angle ?? 0) - (previous.angle ?? 0)) > ANGLE_TOL)) rows.push([]);
    rows[rows.length - 1].push(g);
    previous = run;
  }
  return rows;
}

/** Lay out whole fragments. Sorting individual letters would interleave two overlapping words. */
function gridLayout(glyphs: GlyphEvent[]) {
  const spans: [number, number][] = [];
  const fragments = buildFragments(glyphs.map(g => g.text ? g : { ...g, text: '\uFFFC' }), spans);
  const widths: number[] = [];
  const starts = new Set<GlyphEvent>();
  let origin = Infinity;
  const runs = spans.map(([from, to], index) => {
    const run = runFromGlyph(glyphs[from], spans[index]);
    const last = runFromGlyph(glyphs[to - 1]);
    run.endX = last.endX;
    run.endY = last.endY;
    run.text = 'x'; // One sortable position per fragment, including unmapped ActualText members.
    starts.add(glyphs[from]);
    const { start, end } = axisKeys(run);
    origin = Math.min(origin, start);
    const width = (end - start) / [...fragments[index].text].length;
    if (width > 0 && Number.isFinite(width)) widths.push(width);
    return run;
  });
  const layout = layoutLines(runs);
  const rows: GlyphEvent[][] = [[]];
  for (let i = 0; i < layout.text.length; i++) {
    const span = layout.refs[i];
    if (span) {
      for (let j = span[0]; j < span[1]; j++) rows[rows.length - 1].push(glyphs[j]);
    } else if (layout.text[i] === '\n') rows.push([]);
  }
  widths.sort((a, b) => a - b);
  const pitch = Math.max(0.5, widths[Math.floor(widths.length / 2)] ?? 6);
  return { rows, starts, origin, pitch };
}

function spatialText(glyphs: GlyphEvent[], mode: 'raw' | 'grid', semantic: boolean): string {
  const grid = mode === 'grid' ? gridLayout(glyphs) : undefined;
  const rows = grid?.rows ?? rawRows(glyphs);
  const emitted = new Set<NonNullable<GlyphEvent['actualTextSpan']>>();
  const result: string[] = [];
  let previousLine: number | undefined;
  for (const row of rows) {
    let line = '', column = 0;
    let keepThrough = 0;
    let prevEnd: number | undefined;
    for (const g of row) {
      const { start, end } = axisKeys(runFromGlyph(g));
      const gap = prevEnd === undefined ? 0 : start - prevEnd;
      prevEnd = end;
      const span = semantic && g.actualTextSpan;
      if (span && emitted.has(span)) continue;
      if (span) emitted.add(span);
      const value = span ? span.text : g.text;
      if (!value) continue;
      const wordGap = gap > (grid ? 0.25 : 0.2) * (g.fontSize || 12);
      if (!line || wordGap || grid?.starts.has(g)) {
        // Cap the grid index so a distant stamp cannot allocate a line as wide
        // as its numeric coordinate. Overlapping words retain a separator at a gap.
        let spaces = wordGap && line && !line.endsWith(' ') && !value.startsWith(' ') ? 1 : 0;
        if (grid) {
          const target = Math.min(4096, Math.round((start - grid.origin) / grid.pitch));
          if (line && grid.starts.has(g) && target < column) spaces = 1;
          if (target > column) spaces = Math.max(spaces, target - column);
        }
        line += ' '.repeat(spaces);
        column += spaces;
      }
      line += value;
      column += [...value].length;
      if (span) keepThrough = line.length;
    }
    if (!line) continue;
    const baseline = axisKeys(runFromGlyph(row[0])).line;
    if (mode === 'grid' && previousLine !== undefined && baseline - previousLine > 1.5 * row[0].fontSize) result.push('');
    result.push(line.slice(0, keepThrough) + line.slice(keepThrough).trimEnd());
    previousLine = baseline;
  }
  return result.join('\n');
}

function isFormXObject(doc: Document, d: PdfDict): boolean {
  const s = doc.resolve(d.get('Subtype'));
  return isName(s) && s.name === 'Form';
}
function isImageXObject(doc: Document, d: PdfDict): boolean {
  const s = doc.resolve(d.get('Subtype'));
  return isName(s) && s.name === 'Image';
}
function resolveDict(doc: Document, o: PdfObject | undefined): PdfDict | undefined {
  const r = doc.resolve(o);
  return isDict(r) ? r : undefined;
}

/** The /MCID of a BDC properties operand: an inline dict, or a name resolved
 *  through the page's /Properties resource. Undefined when there is no MCID. */
function mcidFromProps(doc: Document, properties: PdfDict | undefined, operand: PdfObject | undefined): number | undefined {
  let d: PdfObject | undefined = operand;
  if (isName(operand)) d = properties?.get(operand.name);
  const dict = doc.resolve(d);
  if (!isDict(dict)) return undefined;
  const m = doc.resolve(dict.get('MCID'));
  return typeof m === 'number' ? m : undefined;
}
/** Open an /Artifact scope: report it, and hand back its address as the scope
 *  every op until the matching EMC belongs to.
 *
 *  The property list is resolved by the same rule `mcidFromProps` applies — an
 *  inline dict, or a name through /Resources /Properties — so the BDC operand
 *  has one grammar here rather than two. */
function openArtifact(
  ctx: Ctx, addr: ContentAddr, operand: PdfObject | undefined,
  properties: PdfDict | undefined, parent: ContentAddr | undefined,
): ContentAddr {
  if (ctx.visitor.artifact) {
    let d: PdfObject | undefined = operand;
    if (isName(operand)) d = properties?.get(operand.name);
    const dict = ctx.doc.resolve(d);
    ctx.visitor.artifact({ addr, properties: isDict(dict) ? dict : undefined, parent });
  }
  return addr;
}

/** True when a BMC/BDC tag operand is the /Artifact tag. */
function isArtifactTag(operand: PdfObject | undefined): boolean {
  return isName(operand) && operand.name === 'Artifact';
}
function num(o: PdfObject | undefined): number { return typeof o === 'number' ? o : 0; }
function nums(arr: PdfObject[] | undefined): number[] {
  return isArray(arr) ? arr.filter((x): x is number => typeof x === 'number') : [];
}
