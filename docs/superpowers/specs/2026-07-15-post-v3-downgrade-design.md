# `post` 2.0 → 3.0 Downgrade in the Font Shrinker — Design

**Issue:** aspose-pdf-foss-for-ts-gfs · Optimize: downgrade 'post' to version 3 when glyph names are provably unused
**Date:** 2026-07-15

## Current behavior

The [font pass](../../../README.md#when-optimization-removes-glyph-names)
can discard the name index and string pool of a version 2.0 `post`
table. `gfs` made this conditional because [simple TrueType fonts](2026-07-15-simple-font-subsetting-design.md)
can resolve `/Differences` through names absent from the Adobe Glyph
List. A shared font keeps its names whenever any user may need them.
[Compare the two saved subsets](../notes/2026-12-19-cff-subsetting.md#compare-glyph-name-retention)
to check the table, retained outlines and encoded stream size.

## Who resolves glyphs by name

| Font dict | Chain | Needs `post`? |
|---|---|---|
| Type0 / Identity-H | code → CID → GID via `CIDToGIDMap` or CFF charset | No — never consults a name |
| Simple TrueType, nonsymbolic | `/Encoding` + `/Differences` → name → AGL → cmap, falling back to `post` for names outside the AGL (PDF 32000 9.6.6.4) | Yes |
| Simple TrueType, symbolic | raw code → cmap (3,0)/(1,0) | Not in principle, but the `/Flags` symbolic bit is widely wrong in the wild and a font can carry both a symbol cmap and `/Differences` |
| Simple CFF | code → name → charset | Bare CFF has no `post`. A simple user also protects any names in an OpenType wrapper. |

Type 0 and its CIDFont descendants select glyphs by number.

### Why not a per-name proof for simple fonts

A tempting extension: downgrade a simple font too, when every *used* code
resolves without the `post` chain. Rejected. `glyphusage.ts` unions all
defensible chains because viewers disagree on which to follow, while a real
viewer follows a priority order. A name our union judged redundant could be the
one a given viewer actually resolves through, and dropping it swaps in a
different glyph. The failure is silent and visual. This contradicts the scan's
stated "skip on any doubt" policy for a P4 size win.

## Scope

The table belongs to the sfnt wrapper. [`shrinkGlyf` and `shrinkCffSfnt`](../../../src/fontshrink.ts)
both honor `dropGlyphNames`. The optimizer uses the first for `FontFile2`
and TrueType outlines in `FontFile3` with `/Subtype /OpenType`. It uses
the second for OpenType CFF. A bare `Type1C` or `CIDFontType0C` stream
has no wrapper. Name-keyed CFF preserves its own charset and Encoding.

## Architecture

The optimizer decides eligibility. The shrinker rewrites the table.

### 1. `rewritePostV3` — `src/fontshrink.ts`

```ts
function rewritePostV3(post: Uint8Array): Uint8Array | undefined
```

A `post` v2.0 table is a 32-byte header (version, `italicAngle`,
`underlinePosition`, `underlineThickness`, `isFixedPitch`, and four
`min/maxMemType42/1` hints), then `numGlyphs` (uint16 at offset 32), the glyph
name index array, and the name pool. Version 3.0 is the 32-byte header alone.

When the table contains at least 32 bytes and starts with `0x00020000`,
copy the header and write `0x00030000` into its first four bytes.
Bytes 4–31 stay identical. Shorter inputs and other versions pass
through unchanged. The helper does not parse the discarded name pool.

### 2. Opt-in on the shrinker

```ts
function shrinkGlyf(font: SfntFont, keep: Set<number>, opts?: { dropGlyphNames?: boolean }): ShrinkResult
```

The internal option defaults to false. `shrinkCffSfnt` accepts the
same option after its load limits. Both retain the original table
when the helper returns `undefined`.

### 3. `glyphNameDroppableFonts` — `src/optimize.ts`

```ts
function glyphNameDroppableFonts(doc: Document): Set<PdfDict>
```

[`glyphNameDroppableFonts`](../../../src/optimize.ts) examines indirect
`/Type /Font` dictionaries before the first replacement. It resolves
the original program stream through each font's descriptor. Type 0
fonts reach the descriptor through a CIDFont descendant.

A simple font or an unknown or missing subtype protects the entire
stream. The three exempt subtypes are `Type0`, `CIDFontType0` and
`CIDFontType2`. A descendant describes the same numbered glyph path
as its parent. Treating it as a simple font would protect every
Type 0 stream.

The result contains eligible font dictionaries. The separate usage
scan groups dictionaries by their original program. Every member must
be in the eligible set, so a user absent from the first scan also
prevents removal. Replacing a descriptor changes the stream identity,
which is why both scans precede mutation.

## Data flow

```
optimizeFontsSteps
  ├── glyphNameDroppableFonts(doc) → eligible font dictionaries
  ├── collectGlyphUsageSteps(doc, context) → usage by font
  └── groupByProgram(...) → one group per original stream
        ├── incomplete usage → skip the entire group
        └── shrinkOne(doc, group.prog, group.gids, dropNames)
              └── shrinkGlyf or shrinkCffSfnt for sfnt programs
                    └── rewritePostV3 when every user permits it
```

The usage scan reads glyph names before the rewrite. The group keeps
the union of glyph IDs used by its fonts.

## Error handling

A decode or shrink failure can produce a skip in `OptimizeReport`.
A replacement must save at least one encoded stream byte. See
[the font-only example](../../../README.md#check-simple-font-subsetting)
for the difference between program savings and final file size.

## Report

The savings contribute to one `bytesSaved` value per rewritten program.
There is no separate field for removed names.

## Testing

TDD, vitest, fixture builders in `test/helpers/` per repo convention.
Use [`buildPostV2`](../../../test/helpers/build-sfnt.ts) with
[`customGlyphNames`](../../../test/helpers/build-optimize-pdf.ts).

**`test/fontshrink.test.ts`**
- With `dropGlyphNames`: `postNames()` is `undefined`, the `post` table is
  exactly 32 bytes, version reads 3.0, and header fields (`italicAngle`,
  `underlinePosition`, `isFixedPitch`) match the input.
- Without the flag: `post` is byte-identical to the input.
- A `post` already at v3.0 is left alone; a v1.0 `post` is left alone.
- Glyph outlines and `numGlyphs` are unaffected either way.

**`test/optimize.test.ts`**
- Type0 with a `post` v2.0: names gone after `Optimize`, program strictly
  smaller, `GetText()` byte-identical across `Save` + re-`Open`. **This is also
  the regression test for the descendant-exclusion trap above** — get that wrong
  and the names survive, so this test fails loudly rather than silently
  degrading into a no-op.
- A `FontFile2` shared by a Type0 dict and a simple dict: names survive.
- [The optimizer tests](../../../test/optimize.test.ts) exercise both
  paths with [`buildWholeFontPdf` and `buildSharedProgramPdf`](../../../test/helpers/build-optimize-pdf.ts).

## Shared programs

The [current optimizer](../../../src/optimize.ts) groups font dictionaries
by their original stream before rewriting it. A common program keeps
the union of required glyphs, and any simple user protects its names.
The [shared program regression](../notes/2026-12-19-cff-subsetting.md#shared-font-programs)
for `4hf` checks both outlines after saving. Glyph-name retention and
outline retention are independent. If any usage scan is incomplete,
skip the entire program. Report savings once per rewritten stream.
When the same program has [two descriptors](../notes/2026-12-19-cff-subsetting.md#compare-two-descriptors-for-one-program),
inspect both stream references after saving. A second descriptor can
still reach the original program (`hz42`), so reading its `post` names
alone does not test name retention in the subset.
