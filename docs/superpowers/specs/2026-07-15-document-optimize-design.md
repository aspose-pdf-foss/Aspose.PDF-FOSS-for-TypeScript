# Document Optimization (`doc.Optimize`) — Design

**Issue:** aspose-pdf-foss-for-ts-doo · Document optimization (doc.Optimize)
**Date:** 2026-07-15

## Problem

`doc.Optimize()` rewrites eligible embedded programs and streams in
the live model. Save to measure the file size. The reported byte
difference measures stream payloads.

## Scope

The original `doo` work covered fonts, deduplication and compression.
[The JPEG encoder](2026-07-15-jpeg-encoder-design.md) supplied the quality
setting needed by [image optimization](2026-07-15-image-optimization-design.md)
(`kqy`). The [current pass list](../../../README.md#optimize-fonts-images-and-structure)
includes default form resource pruning and the separate opt-in image passes.

The three original passes aim to preserve rendered content. They change
object sharing, encoded bytes and embedded font programs. Use the
[default pass checks](../notes/2026-12-19-image-optimization.md#measure-the-default-passes)
to verify content and measure file size separately.

## Architecture

Five new focused modules, following the repo's one-concern-per-file convention.
`Document.Optimize` is a thin delegate, mirroring how `ConvertToPdfA` delegates
to `conversion.ts`.

| Module | Responsibility |
|---|---|
| `src/optimize.ts` | Public `OptimizeOptions` / `OptimizeReport`, orchestrator |
| `src/glyphusage.ts` | Raw-code content scan → per-font used-GID sets + completeness |
| `src/fontshrink.ts` | Sparse font-program shrink (glyf blank, CFF blank, table drop) |
| `src/dedup.ts` | Merge matching indirect streams, comparing decoded samples for eligible images |
| `src/recompress.ts` | Flate unfiltered streams; re-deflate existing Flate at max level |

### Pass order

The current order is `dr` → `images` → `jbig2` → `unembedStandard14` →
`fonts` → `dedup` → `compress`. Only `dr` and the last three run by default.
Pruning first avoids processing unused form resources. Unembedding before
subsetting avoids rewriting a program that will be removed. Image and font
rewrites can create duplicates, so deduplication runs after both. Compression
then processes the surviving streams.

On a [framed proof sheet](../notes/2026-12-19-image-optimization.md#compare-framed-proof-sheets),
each imported page can bring another copy of a font subset. A program
too small to shrink further still participates in deduplication.
Check `skipped` and `dedup` separately, then reopen and compare the
labels, frames and rendered pixels.

## Concern 1: Fonts

### Key constraint: the live-content contract

This is the inverse of the `AddFont` situation. `subsetGlyf` (src/subset.ts) is
free to renumber GIDs because it runs at `Save` on a font nothing references yet
— `EmbeddedFont.encode` emits draw-time codes and the subsetter picks the
numbering to match.

Here the content streams **already exist**. Their codes resolve to glyphs through
`/Encoding` + `cmap` (simple fonts) or through CIDs (Type0). Renumbering means
rewriting those mappings across a document we did not author, and a mistake
silently renders blank or wrong glyphs — a failure that looks fine until someone
reads the page.

### Approach: sparse blanking

Keep `numGlyphs`, GID numbering, `cmap`, `/Widths`, `/W`, `/Encoding`, and
`CIDToGIDMap` **untouched**. Drop only the outline bytes of unused glyphs, and
drop tables that rendering already-positioned text does not need.

Preserving the character mappings allows text extraction to succeed
even if the scan missed a glyph and the writer erased its outline.
Compare the saved outlines and the rendered page with the source.

- **glyf**: unused glyph entries become zero-length; `loca` is rebuilt at the
  same entry count (`numGlyphs + 1`).
- **CFF** (`FontFile3` `/CIDFontType0C`, and `/OpenType` whole-embeds): unused
  charstrings are replaced with a bare `endchar`; charset and `numGlyphs` intact.
- **Tables dropped**: `GSUB GPOS GDEF BASE JSTF DSIG kern hdmx VDMX LTSH PCLT
  gasp EBDT EBLC CBDT CBLC sbix SVG MATH`. These are layout/hinting/bitmap
  tables irrelevant to text already positioned in a content stream, and are often
  a bigger win than the outlines.
- [Glyph name removal](2026-07-15-post-v3-downgrade-design.md) (`gfs`)
  can replace `post` 2.0 with a 32-byte version 3.0 header in TrueType
  and OpenType programs. A simple user protects the names for every
  font sharing the stream.
- [Simple TrueType and CFF](2026-07-15-simple-font-subsetting-design.md)
  shipped in `4by`. The TrueType path keeps the `post` names available
  to simple fonts. `shrinkNameKeyedCff` preserves Type1C names while
  `shrinkCff` handles CID-keyed programs. [OpenType-CFF checks](../../../test/optimize-otto.test.ts)
  cover whole-face programs such as the [authoring fallback](2026-07-13-cff-subsetting-design.md).
  Type 1 programs use a separate shrinker. [Compare both Nimbus Sans
  programs](../notes/2026-12-19-cff-subsetting.md#compare-type-1-and-opentype-cff)
  for `29z6.1` and `29z6.2`. [Full program removal](../notes/2026-12-14-font-unembedding.md#convert-after-removing-the-program)
  is a separate opt-in pass.
- Group usage by embedded stream (`4hf`). An incomplete scan for any
  dictionary sharing the program prevents a rewrite for every user.
  With [two descriptors for the same stream](../notes/2026-12-19-cff-subsetting.md#compare-two-descriptors-for-one-program),
  only the first receives the replacement (`hz42`).

[`assembleSfnt`](../../../src/subset.ts) handles both the TrueType
`0x00010000` and OpenType `OTTO` tags.

### Glyph usage scan

Subsetting needs **used GIDs per font dict**. The existing `visitContent`
(src/text.ts) cannot supply them: `GlyphEvent` exposes decoded `text`, not raw
codes, and carries no reference to the owning font dict; `TextFont` (src/font.ts)
maps code→Unicode and never exposes code→GID.

So `glyphusage.ts` is a new scanner over the `content.ts` tokenizer. It tracks
`Tf` against the active scope's resource `/Font` dict and collects raw codes from
`Tj`, `TJ`, `'`, and `"`.

```ts
type UsageMap = Map<PdfDict /* font dict */, { gids: Set<number>; complete: boolean }>;
```

**Sites walked** — a font missed here is a font whose glyphs we could wrongly
blank, so the scan is deliberately wide: page `/Contents`; Form XObjects
(recursive, depth-capped at 8 per the existing `MAX_XOBJECT_DEPTH` precedent);
annotation `/AP` `/N`, `/D`, `/R` streams with their own `/Resources`;
tiling-pattern content streams; Type3 `/CharProcs`. Cycle-guarded by visited-dict
sets.

**Code-to-GID resolution.** For simple fonts, [retain every candidate](2026-07-15-simple-font-subsetting-design.md)
for each shown byte. For Type0, both Identity-H and Identity-V use
two-byte codes.

- **Type0, CIDFontType2** — code (2 bytes) = CID; GID =
  `CIDToGIDMap[CID]`, or CID when `CIDToGIDMap` is `/Identity`.
- **Type0, CIDFontType0** — GID = CFF charset lookup(CID).

### Skip policy

A font is skipped (and reported with a reason) whenever its usage cannot be
fully accounted for. `complete: false` when:

- any content stream in a scope fails to parse — this marks every font in **that
  scope's** `/Font` dict incomplete, which is the correct granularity since a
  broken stream could have shown any of them;
- a Type0 encoding is neither Identity-H nor Identity-V,
- a font is Type3, has no usable mapping or contains an unresolved shown code,
- a font dict is reachable from a `/Font` resource dict the scan never walked.

The last check catches an unvisited font. It cannot catch a missed
use of a font already seen elsewhere. In particular, test [a page
stream boundary and a restored graphics state](../notes/2026-12-19-cff-subsetting.md#check-the-active-font)
(`begq`, `bwdv`) with a different glyph on each side.

## Concern 2: Dedup

Only indirect streams participate. The ordinary key combines a dictionary
serialized in sorted key order (including references) with a SHA-256 digest
of the raw bytes.

For unfiltered images and images using only Flate, LZW, RunLength,
ASCII85 or ASCIIHex, compare decoded samples. Ignore the encoding keys
`Filter`, `DecodeParms`, `DP`, `Length` and `DL` but retain properties such as
the color space and mask reference. Images with DCT, JPX, JBIG2 or CCITT
filters use the ordinary key.

For `29z6.3`, check the [indirect predictor case](../notes/2026-12-19-image-optimization.md#check-indirect-filters).
The current sample comparison can omit a predictor stored in a separate
object (`sjds`). Removing the encoding keys then hides the difference.

**Exempt `/Type`**: `Page`, `Annot`, `OCG`, `Sig`, `XRef`, `ObjStm`, `Metadata`.
These are objects whose *identity* is meaningful even when their content is
identical — merging two OCGs collapses two layers into one.

Keep the smallest encoded payload, breaking ties by lowest object number.
Rewrite references and remove duplicates. Merging two masks can make their
parent images match on the next pass. Stop when a pass merges nothing or
after eight passes.

Restricting to streams is what makes this safe against `Document`'s own
bookkeeping: `pageObjNums` and `EmbeddedFont.objNum` both point at **dicts**, so
no stream merge can invalidate them. Streams are also where the bulk of real
duplication lives (images and font programs repeated per page).

## Concern 3: Compress

The model pass is separate from `Save({ compressed: true })` (xref
stream and ObjStm) and `Save({ streamFilter })`, which act at serialize
time. [An indirect filter](../notes/2026-12-19-image-optimization.md#check-indirect-filters)
can be mistaken for an empty chain (`oha0`), changing the decoded bytes.

- **Unfiltered stream** (empty `/Filter` chain) → `deflateSync` level 9, set
  `/Filter /FlateDecode`.
- **Single Flate filter** (`FlateDecode` or `Fl`) → inflate the raw payload
  and deflate the result at level 9. Skip multi-filter chains.

The re-deflate deliberately operates on **raw inflated bytes, not
`decodeStream`**. `decodeStream` applies any `/DecodeParms` predictor; re-
deflating its output while leaving `/DecodeParms` in the dict would silently
desync the two and corrupt the stream. Working on raw inflated bytes leaves the
predictor params untouched and correct.

**Skipped**: image-codec streams (re-wrapping DCT/JPX/JBIG2/CCITT only grows
them) and the `EXEMPT_TYPES` set (`XRef`, `ObjStm`, `Metadata`) that
`streamfilter.ts` already defines. A stream is replaced only when the result is
strictly smaller.

## API

[`OptimizeOptions` and `OptimizeReport`](../../../src/optimize.ts) describe
the current passes and result types. The defaults enable `dr`,
`fonts`, `dedup` and `compress`. To measure only the font pass, disable
the other three. [Check simple font subsetting](../../../README.md#check-simple-font-subsetting)
shows the complete comparison.

`report.fonts` lists each replaced program's `baseFont`, `gidsKept`,
`gidsDropped` and `bytesSaved`. Inspect `report.skipped` for fonts left
unchanged and the reason. The report estimates savings from raw stream
sizes. Measure the saved file separately.

### Signed documents

Any signature field, including an unsigned one, makes `Optimize` throw
`UnsupportedFeatureError` before running the passes. Optimize the document
before adding signature fields.

## Testing

TDD per house style, with synthetic fixtures built by the existing
`test/helpers/build-sfnt.ts` and `build-cff.ts` builders. Tests live in
`test/optimize.test.ts` (plus per-module tests).

The load-bearing test is **content preservation**: `GetText()` and
`GetTextFragments()` are byte-identical before and after `Optimize`, and the
`Save()` output re-opens cleanly. Everything else is a size win that only counts
if this holds.

Per-concern:

- unused GIDs are blanked while every used GID survives;
- a font used **only** from an annotation `/AP` stream keeps its glyphs (guards
  the scan-wide requirement);
- an unparseable content stream forces a skip with a reported reason (guards the
  skip policy);
- Type0 fonts outside Identity-H and Identity-V are skipped,
- [simple fonts with known usage](../notes/2026-12-19-cff-subsetting.md#simple-fonts-in-existing-pdfs) retain every resolved glyph. An unresolved code produces a skip,
- duplicate image streams merge to one; exempt types (two identical OCGs) do not;
- predictor-bearing Flate streams round-trip byte-identically through recompress;
- a signed document throws;
- repeat the default optimization on the test fixture and check for negligible
  further savings. Optional JPEG recompression can change samples again.

## Follow-up issues

- [Image optimization](../notes/2026-12-19-image-optimization.md) shipped
  in `kqy`. Supplying `images` enables lossy JPEG recompression.
- [Simple-font subsetting](2026-07-15-simple-font-subsetting-design.md) shipped in `4by`.
- `gfs` shipped with [checks for shared and Type 0 programs](../notes/2026-12-19-cff-subsetting.md#compare-glyph-name-retention).
