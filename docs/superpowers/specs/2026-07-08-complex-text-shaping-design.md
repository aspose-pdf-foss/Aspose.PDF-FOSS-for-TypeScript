# Complex-text shaping: bidi + OpenType GSUB/GPOS — Design

**Issue:** aspose-pdf-foss-for-ts-8u0
**Date:** 2026-07-08
**Status:** Implemented (`8u0.1`–`8u0.5`). See [authoring examples](../../../README.md#complex-text-shaping-embedded-opentype-fonts) and [direction checks](../notes/2026-12-17-codecs-standards-and-loaders.md#built-in-shaping-and-cursive-attachment).

## Goal

Shape complex scripts for text authoring (`Page.AddText` / `Page.AddTextBlock`)
with embedded OpenType fonts: Unicode bidi/RTL reordering, ligatures and
contextual substitution (GSUB), and positioning/kerning plus mark placement
(GPOS). With shaping disabled, authoring retains the direct `cmap` path.

**Acceptance:** `AddText`/`AddTextBlock` shape Arabic and Latin-ligature samples
correctly (glyph selection + advances + RTL order); opt-in per font; vitest;
README i18n note updated.

**Scope decision:** full engine — GSUB + Unicode bidi + GPOS kerning + GPOS mark
positioning. Opt-in **per font and per call** ("Both").

## Non-goals

- Script-specific reordering engines (Indic/SEA `RPHF`/reordering, Khmer, etc.).
  Only generic GSUB/GPOS is applied; scripts needing a dedicated reordering
  stage are out of scope.
- Shaping for Standard-14 fonts (Latin/WinAnsi only, no embedded tables).
- `justify` alignment for shaped text (stays a left-alignment fallback, as it
  already is for embedded fonts — `Tw` is inert for 2-byte Identity-H text).
- Vertical writing modes.

## Architecture

The engine sits between "text string + embedded font" and content-stream bytes,
replacing the 1:1 `codepoint → glyph` step **only** when shaping is enabled for
an `EmbeddedFont`. The Standard-14 path and the non-shaped embedded path are
untouched (byte-for-byte identical output).

### New modules (zero runtime deps — `node:` built-ins only)

| Module | Responsibility |
|---|---|
| `src/unicode-data.ts` (generated) | Sorted range tables for `Bidi_Class`, `Joining_Type`/`Joining_Group`, `Script`, `Canonical_Combining_Class`, and bracket/mirroring pairs, with binary-search lookups. Emitted by `npm run gen:ucd`. |
| `src/bidi.ts` | UAX #9 reordering → visual-order level runs; paragraph base-direction detection (`dir: auto` → first-strong P2/P3); script itemization (split runs by Unicode script → OpenType script tag + direction). |
| `src/otlayout.ts` | Parse `GDEF`/`GSUB`/`GPOS`; apply a feature set to a glyph buffer. |
| `src/shape.ts` | `shapeText` splits logical input by script and embedding level, selects joining forms and applies layout. It returns visual-order `ShapedRun[]`. |
| `src/otemit.ts` | Emit positioned glyphs using `Tj`, `TJ` and `Ts`. |

### Touched existing modules

- `src/sfnt.ts` — expose lazily-parsed `GDEF`/`GSUB`/`GPOS` (raw bytes already
  reachable via `table(tag)`); cache parsed tables on the `SfntFont`.
- `src/embeddedfont.ts` records final glyph IDs for subsetting and maps
  character codes to source text for `/ToUnicode`. Two source strings
  sharing an outline can use distinct codes in a custom encoding CMap.
- `src/layout.ts` / `src/stamp.ts` — wrap in logical order, then bidi-reorder +
  shape per line; positioned emission via `otemit`.
- `src/document.ts` — `AddFont`/`AddFontFile` options (`{ shape }`).
- `src/page.ts` — per-call `shape`/`dir`/`script`/`language` options.
- `src/subset.ts` — unchanged. Shaping produces **original** gids (exactly as
  `cmap` lookup does today), which flow into `usedGids`; the existing subset pass
  emits only `glyf`/`head`/`hhea`/`hmtx`/`loca`/`maxp` and remaps gids, so
  GSUB/GPOS/GDEF are naturally absent from the embedded subset. A character
  code selects the original CID, which maps to the subset glyph ID.

## Data model

```ts
interface PositionedGlyph {
  gid: number;      // glyph ID in the embedded font
  code?: number;    // character code when distinct source strings share a glyph
  cluster: number;  // index into the source code-point array (for /ToUnicode + wrap safety)
  xAdvance: number; // font units, post-GPOS
  xOffset: number;  // font units, GPOS placement (marks/cursive)
  yOffset: number;  // font units, GPOS placement
}
interface ShapedRun { glyphs: PositionedGlyph[]; rtl: boolean; }
```

The advance in points is the sum of `xAdvance` values multiplied by
`fontSize / unitsPerEm`. Offsets can move ink outside that advance.
Use [the saved positioning checks](../notes/2026-12-17-codecs-standards-and-loaders.md#check-cursive-placement-in-a-saved-pdf)
to compare measurement, baseline anchoring and glyph placement.

## Shaping pipeline

1. Resolve bidi levels and visual order with `reorderLine`. The base
   direction defaults to first-strong detection (`dir: 'auto'`).
2. Itemize logical text by script and split at each level change. Each
   segment gets a script tag and a direction. An odd level means RTL.
   `script` and `language` select OpenType layout data.
3. **Per segment:**
   a. Map the supplied code points through `cmap`. Keep original
      code-point indices as clusters. Skip unmapped characters.
      [Assessment `5pz`](2026-07-10-unicode-normalization-assessment.md)
      deferred NFC, NFD and canonical mark reordering.
   b. Default features include `ccmp`, `liga`, `rlig`, `calt`, `kern`,
      `mark` and `mkmk`. Arabic joining selects `init`, `medi`, `fina`
      or `isol` by position. See [feature selection](2026-11-12-opentype-features-design.md).
   c. **GSUB** pass: apply enabled features' lookups in list order, mutating the
      buffer (N→1 ligatures, 1→N `ccmp`; clusters merge).
   d. **GPOS** pass: fill `xAdvance`/`xOffset`/`yOffset`; advances seed from
      `hmtx`.
   e. No GSUB/GPOS present → c/d are no-ops (nominal gids + hmtx); bidi/RTL still
      applies.
4. Concatenate segments in visual order. Arabic/RTL runs are shaped in logical
   order then reversed for visual emission. [Mirroring punctuation](../notes/2026-12-17-codecs-standards-and-loaders.md#check-mirrored-punctuation)
   remains a separate gap in built-in glyph selection (`8bjy`).
5. At draw time, record glyph usage for subsetting. Map each emitted
   character code to its source string in `/ToUnicode`. Distinct codes can
   select one glyph when different strings share an outline.

### Wrapping interaction (`AddTextBlock`)

> See [`aq4` wrapping checks](../notes/2026-12-17-codecs-standards-and-loaders.md#unicode-line-breaking)
> for breaks within wide words and the limits of the Unicode rules.

Measure candidate lines in logical order and shape each final line for
emission. A styled span is a separate shaping boundary. Use the same
feature settings when measuring and painting. Embedded fonts fall back
to left alignment for `justify`.

## OpenType layout coverage (`otlayout.ts`)

Shared helpers: Coverage (formats 1/2), ClassDef (1/2), Script/Feature/Lookup
lists, LangSys resolution (`dflt` + requested language tag).

**GSUB lookups:** 1 Single (1/2), 2 Multiple, 3 Alternate (→ first), 4 Ligature
(1), 5 Contextual (1/2), 6 Chaining context (1/2/3), 7 Extension, 8 Reverse
chaining single.

For GSUB type 5 format 1 (`2wm`), coverage selects the first input
glyph and its rule set. Read `glyphCount`, then `seqLookupCount`, then
`glyphCount - 1` more glyph IDs and finally the lookup records. Reading
the second count as a glyph ID prevents valid matches. In a type 6
chained rule the lookup count follows the lookahead sequence.
See the [matching and nonmatching examples](../notes/2026-12-17-codecs-standards-and-loaders.md#contextual-glyph-substitution).
The [bounded extraction check](../notes/2026-12-17-codecs-standards-and-loaders.md#clip-a-contextual-alternate)
uses a wider replacement to test the saved glyph advance while the
underlying Unicode text stays the same.

**GPOS lookups:** 1 Single, 2 Pair/kerning (1/2), 3 Cursive (best-effort), 4
Mark-to-base, 5 Mark-to-ligature (best-effort), 6 Mark-to-mark, 7 Contextual
(2), 8 Chaining context (2/3), 9 Extension.

**Non-chaining format 3.** GSUB 5 and GPOS 7 share a
[coverage offset ordering problem](../notes/2026-12-17-codecs-standards-and-loaders.md#coverage-offsets-in-format-3)
(`drn9`). Both can throw on a valid rule. Test these separately from
the glyph rule fixed in `2wm`.

For type 3 (`97x`), pass the resolved run direction through `applyGpos`,
including nested contextual lookups. Horizontal advances and x offsets
follow that direction. `RIGHT_TO_LEFT` selects the parent of the vertical
attachment. Resolve chains before reversing RTL glyphs for emission.
The `curs` feature is opt-in. See [both direction mismatches](../notes/2026-12-17-codecs-standards-and-loaders.md#built-in-shaping-and-cursive-attachment).

**GDEF:** glyph class def (base/ligature/mark/component) for mark filtering;
mark-attachment class sets; mark-filtering sets. `LookupFlag` bits honored:
`IgnoreBaseGlyphs`, `IgnoreLigatures`, `IgnoreMarks`, `MarkAttachmentType`,
`UseMarkFilteringSet`, `RightToLeft`.

Missing layout tables leave nominal glyphs and advances available. Unsupported
lookups can be skipped. Resource-limit errors still propagate.

## Content-stream emission (`otemit.ts`)

PDF advances the text pen by each glyph's global `/W` width, but GPOS varies
advances/offsets **per occurrence**. Keep `/W` at each glyph's natural `hmtx`
advance and correct per-occurrence:

- **x advance delta** (`xAdvance − naturalAdvance`, e.g. kerning): a number in
  the `TJ` array (PDF subtracts `n/1000 × fontSize`).
- **x placement** (`xOffset`, marks): a `TJ` number before the glyph and its
  inverse after, so the pen returns; the mark's net advance is honored by its
  own delta.
- **y placement** (`yOffset`) adds a scaled offset to the span's base
  rise. Flush the current `TJ` array before changing rise with `Ts`,
  then restore the base rise at the end of the line.

A run becomes one `BT … Tf … rg … Tm … [ … ] TJ … ET`, with `Ts` toggled only
around glyphs needing it. When every glyph has zero offsets and zero advance
delta (plain LTR Latin, no kerning), it collapses to a single `Tj` — **output is
byte-for-byte identical to today** for non-shaped documents.

A `/ToUnicode` entry can map one ligature to its source string.
It cannot by itself restore logical order across runs. For caller-shaped
clusters, see [marked-content extraction](../../../README.md#supply-a-shaping-engine).
The strict fallback path also wraps the logical text in `/ActualText`,
including when the primary face covers every character. [Compare the two
saved labels](../../../README.md#read-a-right-to-left-label-after-saving).
Check unmapped code points separately from legitimate multi-character
ligatures (`g8sp`). A missing U+200C can permit substitution across
the intended boundary (`rl1q`). See [lookup and placement checks](../notes/2026-12-17-codecs-standards-and-loaders.md#trace-a-lookup-to-the-page).

## API surface

Enabling shaping — per font and per call ("Both"):

```ts
// Per font (default for every draw with this handle):
const ar = doc.AddFont(arabicTtf, { shape: true });   // AddFontFile(path, { shape: true }) too
doc.Pages[0].AddText('مرحبا بالعالم', 72, 700, { font: ar, fontSize: 18 });

// Per call — override the font default either way:
doc.Pages[0].AddText(txt, 72, 700, { font: latinHandle, shape: true });   // force on
doc.Pages[0].AddText(txt, 72, 680, { font: ar, shape: false });           // force off
doc.Pages[0].AddText(txt, 520, 660, { font: ar, align: 'right', dir: 'rtl', script: 'arab', language: 'ARA ' });
```

- `AddFontOptions.shape` defaults to false unless a `shaper` is supplied.
- `StampOptions` and `TextBlockOptions` accept `shape`, `features`,
  `dir?: 'auto' | 'ltr' | 'rtl'` (default `'auto'`), `script?: string` (OpenType
  tag, default auto per itemization), `language?: string` (OpenType language-
  system tag, default `dflt`). Per-call `shape` overrides the font flag.
- **Standard-14 fonts:** `shape` is silently ignored (no embedded tables).
- **Effective shaping** happens only when the resolved font is an `EmbeddedFont`
  **and** shaping is on; otherwise today's exact 1:1 path.
- `MeasureText` reflects shaping automatically (runs the same shaper).

## Unicode data (`unicode-data.ts` + `gen:ucd`)

[Phase 2](2026-07-09-bidi-unicode-phase2-design.md) settled the generator
format and download policy (`qg9`). `npm run gen:ucd` runs the plain Node
module [scripts/gen-ucd.mjs](../../../scripts/gen-ucd.mjs). It downloads
missing Unicode 16.0.0 files into the ignored `unicode/` directory. The
generated [lookup module](../../../src/unicode-data.ts) uses binary search
over coalesced ranges for character properties.

| UCD inputs relative to `ucd/` | Generated lookups or test data |
|---|---|
| `extracted/DerivedBidiClass.txt`, `BidiBrackets.txt`, `BidiMirroring.txt` | `bidiClass`, `bracket`, `mirror` |
| `extracted/DerivedJoiningType.txt`, `ArabicShaping.txt`, `Scripts.txt` | `joiningType`, `joiningGroup`, `script`, `scriptTag` |
| `UnicodeData.txt` | `combiningClass`, `quoteClass`, `unicodePunctuation` |
| `LineBreak.txt`, `EastAsianWidth.txt`, `CaseFolding.txt` | `lineBreak`, `eastAsianWidth`, `caseFold` |
| `BidiCharacterTest.txt`, `auxiliary/LineBreakTest.txt` | Both conformance files under `test/fixtures/unicode/` |

Commit the lookup module and both fixtures together. Follow the
[regeneration checks](../notes/2026-12-17-codecs-standards-and-loaders.md#regenerate-unicode-data)
when the pin changes. Cached files have no version in their paths.

## Phasing (each phase = its own implementation plan, PR, and `bd` sub-issue)

- **Phase 1 — OpenType layout core** (`otlayout.ts` + sfnt table exposure):
  GSUB/GPOS/GDEF parsing and application over a glyph buffer, tested against
  synthetic fonts from an extended `build-sfnt.ts`. No PDF integration. The heart
  and the riskiest part.
- **Phase 2 — Unicode/bidi** (`unicode-data.ts` + `gen:ucd` + `bidi.ts`):
  reordering, base-direction, script itemization, Arabic joining-type derivation.
  The [bidi tests](../../../test/bidi-conformance.test.ts) run every data
  row of `BidiCharacterTest.txt`.
- **Phase 3 — Integration** (`shape.ts` + `otemit.ts` + driver/stamp/layout/API/
  README): wire phases 1–2 into `AddText`/`AddTextBlock`, positioned emission,
  opt-in API, Arabic/Latin end-to-end vitest, README i18n note.

## Testing

- **Phase 1:** extend `build-sfnt.ts` to emit `GDEF`/`GSUB`/`GPOS`. Unit tests per
  lookup type: `liga` (f+i→fi), a chaining `calt`, an Arabic `init/medi/fina`
  set, a `kern` pair, a mark-to-base anchor. Assert output glyph buffer +
  positions directly.
- **Phase 2:** unit tests from UAX #9 canonical cases — mixed LTR/RTL, numbers
  (EN/AN), neutrals, mirrored brackets, base-direction detection; script
  itemization boundaries.
- **Phase 3 (acceptance):** build a small font with the above fixtures; run
  `AddText`/`AddTextBlock` on an Arabic sample (joining + `rlig` lam-alef) and a
  Latin ligature sample; assert the emitted content stream — glyph selection
  (ligature/joined gids), advances (kern deltas in `TJ`), RTL visual order — and
  round-trip `GetText()` back to the original Unicode. A regression test asserts
  plain Latin with `shape: false` is byte-identical to pre-feature output.
- `npm run typecheck` + full `npm test` green before closing each phase.

## Authoring guidance

See [built-in shaping](../../../README.md#complex-text-shaping-embedded-opentype-fonts),
[feature selection](../../../README.md#choose-opentype-features) and
[caller-supplied shaping](../../../README.md#supply-a-shaping-engine).
For scripts requiring additional reordering, supply a shaper for the face.
