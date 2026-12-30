// Search annotation appearances and stored values independently. Page
// content search misses both. A /FreeText can repeat its body in its /AP,
// so only the appearance search associates words with page coordinates.
//
// Its own module rather than part of textedit.ts for the reason redactannots.ts
// is its own module rather than part of redact.ts: textedit.ts is
// content-stream search and edit, and this is /Annots object-graph work that
// happens to end in a search. It also holds textedit.ts free of a dependency on
// annotation.ts, the way runlink.ts holds stamp.ts's to one symbol.
import type { Document } from './document.js';
import type { Page } from './page.js';
import type { GlyphEvent, Rect, RefRun } from './text.js';
import { visitFormContent, layoutLines, runFromGlyph } from './text.js';
import { isAnnotVisible, resolveAppearance } from './annotappearance.js';
import { Annotation, wrapAnnotation, readTextString } from './annotation.js';
import { findRanges, buildMatch, type SearchOptions } from './textedit.js';
import { isArray, isDict } from './types.js';
import { readRichTextMarkup } from './formfield.js';
import { richTextToPlain } from './richtext.js';
import type { PdfDict } from './types.js';
import { rethrowLimit } from './errors.js';

/** A match in the text one annotation's appearance stream draws.
 *
 *  Deliberately carries no `GlyphEvent`, unlike {@link TextMatch}: an /AP
 *  stream is not addressable by `ContentAddr`, so any provenance here would be
 *  a value no consumer could act on. */
export interface AnnotationMatch {
  /** The annotation whose appearance drew the matched text. */
  annot: Annotation;
  /** The matched substring of that annotation's assembled appearance text. */
  text: string;
  /** Page-space boxes [x0,y0,x1,y1], one per line with matched glyphs.
   *  Empty for a zero-width match or a match of inferred separators alone. */
  quads: Rect[];
}

const centroidOf = (q: Rect): [number, number] => [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2];
const inRect = (r: Rect, x: number, y: number): boolean =>
  x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];

/** Find every occurrence of `find` in the text drawn by the page's annotations.
 *  A string is matched literally; a RegExp is always applied globally. Results
 *  come back in /Annots order, reading order within each annotation.
 *
 *  Hidden, NoView, popup and switched-off annotations remain excluded
 *  with `includeHidden`. The page-space `region` selects glyph centres
 *  before assembly. `wholeWord` and `ignoreCase` apply to the resulting
 *  text. Use {@link searchAnnotationText} for stored entries.
 *
 *  **Invariant:** ONE `layoutLines` assembly per annotation, never one shared
 *  across annotations or with page content. `layoutLines` groups runs by
 *  baseline Y and orders them by X, so a note drawn over a paragraph shares its
 *  line: a shared assembly would splice the note's words into the paragraph's
 *  and match a query spanning both — a phantom match, not a feature.
 *
 *  **Invariant:** no `GlyphEvent` escapes this module. `buildMatch` produces
 *  `hits`, and they are dropped here; see `visitFormContent` for why an
 *  appearance stream has no honest `ContentAddr`. */
export function searchAnnotations(
  doc: Document, page: Page, find: string | RegExp, opts: SearchOptions = {},
): AnnotationMatch[] {
  const annots = doc.resolve(page.Dict.get('Annots'));
  if (!isArray(annots)) return [];
  const region = opts.region;
  const out: AnnotationMatch[] = [];

  for (const e of annots) {
    const dict = doc.resolve(e);
    if (!isDict(dict) || !isAnnotVisible(doc, dict)) continue;
    const ap = resolveAppearance(doc, dict);
    if (ap === undefined) continue;

    const runs: RefRun<GlyphEvent>[] = [];
    try {
      visitFormContent(doc, ap.stream, page.Resources, ap.place, {
        glyph: (g) => {
          if (!g.text) return;
          if (region && !inRect(region, ...centroidOf(g.quad))) return;
          runs.push(runFromGlyph(g, g));
        },
      });
    } catch (caught) { rethrowLimit(caught);
      // Degrade exactly as pagerender.ts's drawAnnots does: a malformed
      // appearance costs only itself and must not drop the ones after it.
      continue;
    }
    if (runs.length === 0) continue;

    const { text, refs } = layoutLines(runs);
    if (text.length === 0) continue;
    const annot = wrapAnnotation(doc, dict);
    for (const [start, end] of findRanges(text, find, opts)) {
      const m = buildMatch(text, refs, start, end);
      out.push({ annot, text: m.text, quads: m.quads });
    }
  }
  return out;
}

// --- The other reading: text an annotation CARRIES ---------------------------

/** The annotation entries that count as carried text.
 *
 *  /Contents is the body, /T the author label and /Subj the subject line, all
 *  plain PDF text strings. /RC — the markup rich-content entry, 32000-1
 *  12.5.6.2 — joined them in `k2k5`, reduced through `richtext.ts` first: a raw
 *  fragment would let a query for `p` match a tag name, and a naive
 *  concatenation would turn `<p>a</p><p>b</p>` into `ab` and match a query for
 *  that.
 *
 *  **Invariant:** a match's `value` is the entry AS SEARCHED — the reduced text
 *  for /RC, not its markup. The `text` field is a slice of `value`, so
 *  reporting the markup there would index a string the caller never saw.
 *
 *  **Note:** a push button's ROLLOVER CAPTION is also spelled /RC, but it is
 *  nested inside /MK and holds plain text (buttonap.ts). Different entry,
 *  different level; this sweep reads the annotation dict's own keys, so the two
 *  never meet. */
export type AnnotationTextKey = 'Contents' | 'T' | 'Subj' | 'RC';

const TEXT_KEYS: readonly AnnotationTextKey[] = ['Contents', 'T', 'Subj', 'RC'];

/** A match in a stored annotation entry. The entry supplies no glyph
 *  positions. Using the annotation's entire /Rect as a match box can
 *  include unrelated page content. */
export interface AnnotationTextMatch {
  /** The annotation carrying the text. */
  annot: Annotation;
  /** Which entry matched. */
  key: AnnotationTextKey;
  /** The full searched value, reduced to plain text for /RC. */
  value: string;
  /** The matched substring of it. */
  text: string;
}

/** Search in /Annots order, then /Contents, /T, /Subj, /RC order, then
 *  position within the value. Search /RC as plain text with block breaks.
 *  Strings are literal and regular expressions are applied globally.
 *
 *  Scan hidden and popup annotations too. Stored entries have no region
 *  filter. Use searchAnnotations for visible appearance text and quads. */
export function searchAnnotationText(
  doc: Document, page: Page, find: string | RegExp,
): AnnotationTextMatch[] {
  const annots = doc.resolve(page.Dict.get('Annots'));
  if (!isArray(annots)) return [];
  const out: AnnotationTextMatch[] = [];

  for (const e of annots) {
    const dict = doc.resolve(e);
    if (!isDict(dict)) continue;
    let annot: Annotation | undefined;
    for (const key of TEXT_KEYS) {
      // /RC is markup and carries the string-or-stream duality /RV has, so it
      // takes formfield.ts's reader and richtext.ts's reduction rather than the
      // plain text-string route the other three use.
      const value = key === 'RC'
        ? richTextOf(doc, dict)
        : readTextString(doc, dict, key);
      if (value === undefined || value === '') continue;
      for (const [start, end] of findRanges(value, find)) {
        annot ??= wrapAnnotation(doc, dict);
        out.push({ annot, key, value, text: value.slice(start, end) });
      }
    }
  }
  return out;
}

/** An annotation's /RC as plain text, or undefined when absent or unparseable.
 *
 *  Two steps with two owners: `readRichTextMarkup` handles the
 *  string-or-stream duality that /RC shares with a field's /RV, and
 *  `richTextToPlain` handles the markup. Neither throws, which is what keeps a
 *  malformed fragment from taking down a whole page's search. */
function richTextOf(doc: Document, dict: PdfDict): string | undefined {
  const markup = readRichTextMarkup(doc, dict, 'RC');
  return markup === undefined ? undefined : richTextToPlain(markup);
}
