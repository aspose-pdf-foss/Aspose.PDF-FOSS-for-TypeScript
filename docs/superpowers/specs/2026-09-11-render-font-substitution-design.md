# Render-time font substitution (`lqcs`)

[Supply fonts for rendering](../../../README.md#supply-fonts-for-rendering)
when a PDF relies on locally installed faces. The 2026-09-11 folder
design (`lqcs.2`) includes collection matching (`lqcs.3`). It builds on
Unicode lookup for composite fonts (`lqcs.1`). This revision includes
symbolic fallback (`lqcs.4`) and byte sources (`lqcs.5`).

## Scope

A PDF can name `/MS-Mincho` and supply a Japanese encoding without
embedding the outlines. With a suitable registered face the rasterizer
can draw the mapped characters. The bundled Latin faces alone would
leave boxes for those glyphs.

`buildGlyphSource` in `raster.ts` supplies outlines for raster output,
including `ToImage`, `ToTiff` and raster backdrops. Registration leaves
extraction, advances and editing unchanged. It neither embeds a font
in the saved PDF nor adds an authoring source for `LoadFontByName`.
`htmlfontembed.ts` checks the PDF's own font program before embedding.
`ToSvg` emits text with a CSS family stack and leaves font selection to
the viewer. Compare raster pixels to verify a substitution.

## Design

`fontsubst.ts` exposes `resolveSubstitute(faces, req, cmapOf)`. Its
inputs are face records, a request derived from the PDF font dictionary
and a callback for obtaining character coverage. The resolver can be
tested with synthetic records. `Document` owns the file and byte caches.

### The API

```ts
RegisterRenderFontFolder(dir: string, opts?: { sniff?: boolean }): void;
RegisterRenderSystemFonts(): void;
AddRenderFont(bytes: Uint8Array, opts?: { faceIndex?: number }): void;
```

Folders are indexed recursively on demand. Re-registering a directory
keeps its position and can enable sniffing. System directories are
opt-in and machine-dependent. `AddRenderFont` parses one face at the
call site, so unreadable bytes or invalid collection indexes can raise
`PdfParseError` immediately. The zero-based index defaults to 0.
Register each desired face separately.

### Resolution

A usable embedded program wins. For a Type 0 font the renderer reads
the descendant's descriptor. For a missing program, try the [handler
and ordered rules](2026-10-24-font-substitution-rules-design.md) before
automatic matching.

**Name.** Strip a six-letter uppercase subset prefix
(`AAAAAB+MS-Mincho` becomes `MS-Mincho`). `resolveByName` tries a
case-insensitive PostScript name, then `matchChain` for the family,
slant and weight. A name match takes precedence over coverage.

**Coverage.** Keep up to 256 distinct first code points. A nonempty
`/ToUnicode` sample takes precedence. For a known collection without
that sample, probe from CID 1 in steps of 61 through 20,000 or until
the cap. A simple font can use its encoding.

The `OS/2.ulUnicodeRange` filter admits faces with no range metadata.
When present, the filter admits a face if any known bit matches or if
the sample has no known bits. A mixture of mapped and unmapped blocks
can exclude a suitable face (`ula8`). Type 1 bytes may also lose family
and range information (`bovn`). [Compare coverage before and after
filtering](../notes/2026-12-30-font-management.md#check-coverage-before-and-after-filtering).

Confirm at most the first 64 admitted faces against their actual `cmap`.
A match must cover at least half the sample. Rank by coverage, then
agreement with the descriptor's serif bit, then source order. Byte
records precede folder records.

**Fallback.** With no usable match, the renderer normally uses a bundled
Standard 14 substitute. An unrecognised simple font with Symbolic set,
Nonsymbolic clear and no `/Encoding` gets placeholder boxes. A registered
Latin face can still win by coverage before that check (`wfhh`).
[Check both symbol renders](../notes/2026-12-30-font-management.md#check-symbols-with-and-without-render-sources).

### Why there is no family-name table

The original proposal added a list of preferred families per collection.
A known ordering already supplies a sample through `cidunidata.ts`.
A differently named face can therefore qualify on its actual coverage.

What a name table would have added is *preference* — pick MS Mincho over
whatever CJK face sorts first, serif over sans. That is a judgement list, not
a standard, and this repo does not ship constants nobody checked against a
source: a wrong entry would be invisible, since a wrong-but-plausible CJK face
still renders readable text. The three candidate sources to port from
(poppler's `GlobalParams`, fontconfig's `65-nonlatin.conf`, pdf.js's
standard-font map) disagree with each other, so choosing one is itself the
judgement it was meant to avoid.

Coverage scoring instead rests on `cidunidata.ts`, which is **already
vendored, already pinned** (mapping-resources-pdf 20230118) and already
anchored. Nothing unanchored ships, and the two rungs are one code path rather
than two that can disagree about one document.

Several CJK faces may tie. The serif bit and registration order cannot
guarantee the original design or coverage of every character on a page.

### `GlyphSource` and the `lqcs.1` rule

A composite substitute uses the first mapped Unicode code point for
each glyph. The PDF's CID used directly in a Latin character map could
select an unrelated outline. The PDF's `/W` and `/DW` still set advances.
A missing glyph can produce a box. Internal tests can inspect
`substituted` and `substituteFamily` as well as comparing ink.

### Caching and cost

- `indexFolder` caches by directory and sniff mode for the process.
- Loaded file faces are cached by path and collection index per document.
  A coverage check can use the loaded font or a partial `peekCmap` read.
- Each byte record identifies its own parsed face. Its synthetic path
  never goes to the filesystem.
- The raster sink caches glyph sources per PDF font dictionary.
  Sampling the dictionary keeps the answer independent of page text.

## Acceptance

[Compare the same page before and after registration](../notes/2026-12-30-font-management.md#compare-render-font-sources).
Check a folder and the equivalent byte face against a baseline with
no render sources. Confirm that glyphs change while the SVG, text and
advances remain stable. [Use a CID distinct from the mapped Unicode
character](../notes/2026-12-30-font-management.md#compare-cids-and-unicode).

## Testing

**Hermetic, with no vendored CJK font.** `test/helpers/build-sfnt.ts`'s
`buildNamedFont` gains a `cmap` option so a synthetic face can cover chosen
codepoints (U+4E00 and neighbours) with a distinctive filled glyph; fonts are
written to a temp directory through `font-byname.test.ts`'s existing
`folderWith` pattern. Vendoring a real CJK face is rejected: Noto Sans CJK is
tens of megabytes, and what is under test is the resolution, not somebody
else's outlines.

**The acceptance case must compare renders, not assert that ink appears.**
`lqcs.1` measured that the unfixed build paints hairline placeholder **boxes**
— 1120 ink pixels for a four-CID run at 48pt — so a fixture asserting ink
passes on a build where nothing resolved. The case renders the same page with
and without the folder and compares against the face's own filled glyph.

Every rung gets its own mutation check, and three fixture shapes are known in
advance to be needed, each because the obvious one measures nothing:

- **Name must outrank coverage**: a face whose family matches `/BaseFont` but
  covers *less* than a rival, or the two rungs agree and the ordering is
  unfalsifiable.
- **The `cmap` confirm must outrank `ulUnicodeRange`**: a face claiming a
  range its `cmap` does not deliver. With honest faces the pre-filter and the
  confirm agree and the confirm can be deleted.
- **The serif tie-break**: two faces of *equal* coverage differing only in
  `sFamilyClass`. Any coverage difference settles it first and the rule goes
  unmeasured.

**Fences.** `test/html-identity.test.ts` and the existing render suites are
the fence for "nothing moved with nothing registered" — but the structural
argument above is the real guarantee, and it is asserted directly.

## Related checks

Run the [font management tests](../notes/2026-12-30-font-management.md#run-locally)
with the fixture fonts. Include the [substitution checks](../notes/2026-12-30-font-management.md#substitution-checks)
when changing resolution order or handler caching.
