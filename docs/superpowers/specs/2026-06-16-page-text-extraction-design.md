# Page Text Extraction — Design

> `y9p7` · [Check indirect page and Form filters](../notes/2026-12-19-content-editing.md#read-indirect-page-filters).
> Verify the decoded page budget across streams and retain stream
> boundaries for text edits.

> `g6nt` · When a simple font omits `/Widths`, check for an embedded
> program advance before applying [Standard-14 metrics](../notes/2026-12-19-proof-sheets-and-text.md#standard-14-advance-widths).
> [Compare mapped characters](../notes/2026-12-19-proof-sheets-and-text.md#check-encoded-latin-advances)
> when the text extracts correctly but a Latin advance is still 500 units.

**Issue:** aspose-pdf-foss-for-ts-e37 (P2, feature)
**Date:** 2026-06-16
**Depends on:** content-stream tokenizer (`src/content.ts`, issue 6lc — shipped)

## Goal

[`Page.GetText(options?: TextReadOptions): string`](../../../README.md#extract-text)
reads page text, including invisible OCR runs on active layers. Walk
the content-stream op tuples from the tokenizer
(`parseContentStream`), track text/graphics state, decode showing-string bytes
through the active font's encoding, and assemble runs into lines.

### Acceptance criteria (from the issue)

- `GetText()` returns expected text for WinAnsi simple-font PDFs.
- `GetText()` returns expected text for `/ToUnicode`-mapped PDFs.
- Spaces and line breaks are reasonable.
- Image-only (no text-showing) pages return `""`.

## Design decisions

These were settled during brainstorming:

1. **Coordinate-based layout** (not op-order heuristics). Track the full text
   matrix so reading order is recovered even when content order differs from
   visual order, and so scaled/rotated content positions correctly.
2. **All three encoding tiers:** simple-font base encodings + `/Differences`;
   `/ToUnicode` CMap (takes precedence); `Type0`/CID composite fonts
   (Identity-H 2-byte codes + ToUnicode).
3. **API** — Each call reads the current page. [Reading order](../../../README.md#choose-a-reading-mode)
   is the default. Raw mode follows the drawing sequence and grid mode
   uses a fixed pitch. `includeHidden` controls optional content.
4. [Glyph-width spacing](2026-06-16-glyph-width-spacing-design.md) (`722`)
   replaced the original half-em estimate. Simple fonts use character
   codes for `/Widths` and composite fonts use CIDs for `/W`.
5. **Recurse into Form XObjects** (`Do`), depth-guarded — headers/footers and
   stamped content often live there, and it reuses the same walker. Image
   XObjects are ignored.

## Module layout

Mirrors the existing per-feature module style (`content.ts`, `image.ts`,
`form.ts`). Zero new runtime dependencies; `node:` built-ins only.

| File | Responsibility |
|------|----------------|
| `src/encoding.ts` | Base encodings as `code(0..255) → Unicode codepoint` arrays for WinAnsi / MacRoman / Standard / PDFDoc. Plus a `glyphName → Unicode` map (a practical Adobe Glyph List subset) with algorithmic handling of `uniXXXX` / `uXXXXXX` names, used to resolve `/Differences`. Pure data + small helpers. |
| `src/cmap.ts` | Parse a CMap stream (`/ToUnicode` or embedded): `begincodespacerange`/`endcodespacerange`, `beginbfchar`/`endbfchar`, `beginbfrange`/`endbfrange`. Produces `{ lookup(code: number): string \| undefined; codeWidth: number }`. Reuses `Lexer` for tokenizing (hex strings, numbers, names, keywords). |
| `src/font.ts` | `TextFont.decodeRun(bytes)` returns text, horizontal and vertical advances and counts. `decodeGlyphs(bytes)` supplies per-code widths and byte ranges. |
| `src/text.ts` | `extractText(doc, page, opts?)` walks the content, positions glyphs and assembles lines. |
| `src/page.ts` | [`GetText(options?: TextReadOptions): string`](../../../README.md#extract-text) delegates to `extractText`. |

`index.ts` exports `Page`, `TextReadOptions` and its base `ExtractOptions`.

## Decoding precedence (`font.ts`)

Simple fonts consume one byte at a time. Type 0 fonts can mix code
lengths in one show string. Use the encoding CMap to find each code
boundary and its CID. `codeWidth` describes the narrowest code.

1. Use `/ToUnicode` wherever it maps the code.
2. For simple fonts, consult `/Differences` and the base encoding.
3. For composite fonts, look up the CID in the Adobe collection when available.

A code can advance the pen even when no readable character results.
[Width lookup](2026-06-16-glyph-width-spacing-design.md#horizontal-width-lookup)
uses the original byte for a simple font and the mapped CID for a composite font.

## Text-state machine (`text.ts`)

`walkScope` shares state and a token counter across a page's streams.
It calls `parseContentStream` on each stream to retain local operator
addresses. [Splitting before Tf or Tj](../notes/2026-12-19-content-editing.md#split-an-operator-across-streams)
can lose operands that are visible in `parseContentStream(page.Contents)`.

Tracked state:

- **Text matrix** `Tm` and **text line matrix** `Tlm` — 2×3 affine
  `[a b c d e f]`. Reset to identity on `BT`.
- **Graphics CTM** with a stack pushed/popped by `q`/`Q` and pre-multiplied by
  `cm`. Render position of a run = `Tm · CTM` applied to the text origin
  (plus text rise `Ts`). This makes scaled/rotated content position correctly.
- Text params: current `TextFont` + font size (`Tf`), char spacing `Tc`, word
  spacing `Tw`, horizontal scale `Tz` (percent), leading `TL`, rise `Ts`.

Operator handling:

| Operators | Effect |
|-----------|--------|
| `BT` / `ET` | `BT` resets `Tm = Tlm = identity`. |
| `Td tx ty` | `Tlm = translate(tx,ty) · Tlm; Tm = Tlm`. |
| `TD tx ty` | `TL = -ty`, then as `Td`. |
| `Tm a b c d e f` | `Tlm = Tm = [a b c d e f]`. |
| `T*` | as `Td 0 -TL`. |
| `Tc/Tw/Tz/TL/Ts` | set the corresponding param. |
| `Tf name size` | resolve font from `Resources/Font/<name>` (cached per dict); set size. |
| `Tj (str)` | show string → emit run; advance `Tm`. |
| `TJ [..]` | show with adjustments; numbers shift position (large negative → potential space). |
| `'` | `T*` then show. |
| `" aw ac (str)` | set `Tw=aw`, `Tc=ac`, `T*`, then show. |
| `Tr` | Record the rendering mode. A non-painting run still contributes text and advances. |
| `q`/`Q`/`cm` | Save and restore graphics state including text parameters. Pre-multiply the CTM on `cm`. |
| `Do name` | if the XObject is a Form (`/Subtype /Form`), recurse: decode its stream, compose its `/Matrix` into CTM, use its `/Resources` (falling back to the page's), depth-guarded (e.g. max depth 8, cycle set). Image XObjects ignored. |

Each show string advances `Tm` once per encoded character code. The
walker transforms the pen positions before and after each glyph,
including rise, and provides these to the reading-order pass. Numeric
`TJ` elements move the pen independently of the glyphs.

## Line / word assembly

From the collected runs:

1. Sort by **Y descending** (PDF Y axis points up), then **X ascending**.
2. Compare the next baseline with the first in the line. Group them
   when the difference is at most `max(2, 0.5 × run.size)`, then sort
   each line by its start positions.
3. For horizontal text, compare the next origin with the previous pen
   end. A gap above one quarter of the next effective size adds a space
   unless either side already supplies one. This includes gaps due to `TJ`.
4. Trim trailing whitespace per line and join lines with `\n`.
5. No runs → `""`.

These steps describe horizontal reading order. [Vertical writing](../../../README.md#read-cjk-text-and-vertical-columns)
uses the vertical advance and orders columns from right to left.

## Testing

TDD per repo convention. New fixture builders in
`test/helpers/build-text-pdf.ts` (mirroring `build-pdf.ts` style — hand-written
classic-xref PDFs), and assertions in `test/text.test.ts`.

Fixtures / cases:

- **WinAnsi simple font** — basic Latin string round-trips.
- **`/Differences`** override — a remapped code decodes to the overridden glyph.
- **`/ToUnicode`-mapped font** — a font whose codes only make sense via the
  ToUnicode CMap (`bfchar` + `bfrange`).
- **`Type0` Identity-H + ToUnicode** — 2-byte codes decode via ToUnicode.
- **Multi-line / multi-run layout** — verifies newline inference between lines
  and space inference between separated runs on one line.
- **`cm`-transformed page** — text under a scale/translate CTM still extracts in
  correct order.
- **Image-only page** — content stream with no text-showing ops → `""`.

Compare [extraction and fixed HTML](../notes/2026-12-18-extraction-fidelity.md#page-text-and-drawing-order)
on the same bytes. An inferred space or an invisible OCR run can appear
in the string even when the spans contain neither.

## Later extensions

See [CMap and vertical text handling](../../../README.md#read-cjk-text-and-vertical-columns),
[symbolic font recovery](../../../README.md#recover-unmapped-text-from-glyph-outlines)
and [positioned and structured reads](../../../README.md#compare-positioned-fragments-and-text-blocks).
