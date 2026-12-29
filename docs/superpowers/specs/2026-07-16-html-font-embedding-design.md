# PDF → HTML export: `@font-face` embedding (`fonts: 'embed'`)

Issue: `aspose-pdf-foss-for-ts-kkh`

The [original fixed layout](2026-07-16-pdf-to-html-export-design.md)
mapped font families to CSS stacks. Issue `kkh` added opt-in WOFF
embedding. See [the public example](../../../README.md#embed-fonts-in-fixed-html)
and [verification cases](../notes/2026-12-18-html-export.md#check-embedded-fonts)
for subsequent Type 1 and bundle support. [Issue `6c88`](../notes/2026-12-18-html-export.md#verify-the-character-map)
corrected the mapping direction for sfnt and bare CFF and prevented
private-use collisions in both output formats.

## Goal

Fixed HTML can supply embedded font programs to the browser. The exporter
reuses glyph selection from the renderer, builds a new character map and
writes WOFF with no additional runtime dependencies. Verify the glyph
lookups separately from the font container.

## Public API

One new field on the existing `HtmlOptions`:

```ts
export interface HtmlOptions {
  // …existing fields…
  /** Font handling in `fixed` mode. Default 'map'.
   *  'map'       — CSS family stacks (serif/sans/mono), no embedded programs.
   *  'embed'     — supply eligible fonts as inline or bundled WOFF files;
   *                fonts whose OS/2 fsType sets the Restricted-License bit
   *                (0x0002) are skipped and fall back to 'map' for that font.
   *  'embed-all' — like 'embed' but ignore fsType (caller assumes licensing
   *                responsibility). */
  fonts?: 'map' | 'embed' | 'embed-all';
}
```

- Meaningful only in `mode: 'fixed'`. In `semantic` mode `fonts` is ignored —
  per-run embedded fonts fight the reflowability semantic mode exists for.
- Default `'map'` keeps current output **byte-identical**.
- No new public types or error types. `HtmlOptions` already flows through
  `Page.ToHtml` / `Document.ToHtml`; the union simply widens.

## Core approach

[The registry](../../../src/htmlfontembed.ts) groups runs by PDF font
dictionary identity within one fixed-layout output. Each eligible
dictionary used for text gets its own character map and `@font-face`.
In [a split bundle](2026-11-26-export-bundles-design.md#assets-and-rendering),
`fixedBodySteps` creates a registry for each page. The same PDF font can
produce different WOFF bytes when the pages use different glyphs. Only
byte-identical assets share a path. [Compare the maps on three pages](../notes/2026-12-18-html-export.md#compare-fonts-across-split-pages).
Standalone HTML uses data URLs. A fragment omits the generated CSS.

The renderer and exporter share `gidForCode`. Use the decoded CID for
a composite font and the encoded character code for a simple font.

```
code --gidForCode--> GID          (font-program indexing; identical to the raster backend)
code --ToUnicode-->  Unicode      (TextFont)
```

The registry records both directions for each new glyph. A PDF subset can
have no usable Unicode map, so the exporter rebuilds the font's `cmap`.

| Map | Key | Value | Consumer |
|---|---|---|---|
| `gidToCp` | PDF program glyph ID | Rendering code point | HTML span text |
| `cpToGid` | Rendering code point | PDF program glyph ID | Character allocation and the WOFF character map |

Type 1 conversion remaps the values of `cpToGid` and the advance indices
to the new glyph order before building the OpenType font.

### Hybrid codepoint assignment

Choose the rendering character once per glyph ID and cache it.

- For a single Unicode scalar that no other glyph has claimed, keep
  that scalar in the span.
- For a ligature, missing text or a collision with another glyph, assign
  the next unused character starting at U+E000. Check `cpToGid` for
  both literal and generated characters before making an assignment.

If a ligature and a different glyph decoded as U+E000 occur together,
the first gets U+E000 and the second gets U+E001, assuming both slots
were free. Reversing the input order reverses the glyph IDs those
characters select. Copy and search operate on the span characters.

When several codes reach one glyph ID, the first assignment wins.
A run can mix real and private-use characters. Runs whose font fails
the embedding check use the mapped CSS stack.

### Advances and intra-run spacing

Horizontal spans use the embedded font's `hmtx` advances. Vertical writing
positions each glyph using the PDF metrics. When building a new metrics
table, the registry scales decoded widths by the program's units per em.

- **glyf / OpenType-CFF fonts** (already sfnt): keep the original `hmtx` — the
  font's native advances — to minimize rewriting and risk. PDF `/Widths` that
  override native advances cause the same sub-glyph drift map mode already has;
  acceptable and pre-existing.
- **bare CFF wrapped into OTF**: no `hmtx` exists, so build one from the
  `decodeGlyphs` em-widths for used GIDs and a nominal advance
  (`unitsPerEm / 2`) for unused GIDs (which the fresh cmap never maps, so they
  never render).

## Font-flavor handling

Flavor comes from the PDF `FontDescriptor` (`/FontFile`, `/FontFile2`,
`/FontFile3` with `/Subtype`) and, for `/FontFile3`, from whether the program
begins with the `OTTO`/sfnt signature (already distinguished by `parseSfnt` vs a
bare CFF).

| PDF program | sfnt already? | Handling | Emitted flavor |
|---|---|---|---|
| `FontFile2` (TrueType `glyf`) | yes | keep all tables, **replace** `cmap` with the fresh one | TrueType sfnt → WOFF |
| `FontFile3` `OpenType` | yes | **replace** `cmap` | sfnt (CFF or glyf) → WOFF |
| `FontFile3` `Type1C` (simple CFF) | no | **wrap** `CFF ` verbatim into an OTF with fresh `cmap` + minimal `head`/`hhea`/`hmtx`/`maxp`/`name`/`OS/2`/`post` | OTF → WOFF |
| `FontFile3` `CIDFontType0C` (CID CFF) | no | Resolve the CID to a glyph and wrap the CFF with the new character map | OTF → WOFF |
| `FontFile` (Type 1) | no | Convert to CFF and remap glyph IDs and advances after moving `.notdef` to zero | OTF → WOFF |
| non-embedded font (Std-14, no `FontFile*`) | — | **not embeddable** | — (map-mode fallback) |

Embeddability is probed once per `fontDict` and cached; a probe failure (parse
error, unsupported flavor, restricted `fsType` under `'embed'`) marks the font
non-embeddable, and all its runs use the existing `FontRegistry` (CSS stack). The
export therefore degrades **per font**, never per document.

### `fsType` policy

For an sfnt program with a readable `OS/2` table, `'embed'` checks
`fsType & 0x0002`. A set bit routes the run to the mapped CSS stack.
`'embed-all'` bypasses this test. Type 1 and bare CFF have no such table.
Check redistribution rights separately for every font.

## Modules

New:

| File | Responsibility |
|---|---|
| `src/sfntwrite.ts` | sfnt **writer** primitives: `buildCmap(map)` (format 4; format 12 when any codepoint > U+FFFF), `assembleSfnt(flavor, tables)` (table directory, per-table + whole-font checksums, `head.checksumAdjustment`), `replaceTable(sfntBytes, tag, data)`, `otfFromCff(cffBytes, cmap, metrics)` (minimal OTF assembly around a verbatim `CFF ` table) |
| `src/woffwrite.ts` | `sfntToWoff(sfntBytes)` — WOFF 1.0 container: 44-byte header + table directory (tag, offset, compLength, origLength, origChecksum) + per-table `zlib.deflateSync` (store uncompressed when deflate does not shrink, per spec) |
| `src/htmlfontembed.ts` | `EmbeddedFontRegistry` selects eligible runs, assigns characters per glyph ID and emits `@font-face` rules and `.eN` classes. The asset writer supplies URLs for bundles. |

[The fixed layout](../../../src/htmlfixed.ts) asks the registry for
a class and per-glyph characters. Horizontal spans join those characters.
Vertical text positions each glyph separately. `fixedBodySteps` combines
the mapped and embedded CSS. [The HTML shell](../../../src/html.ts) adds
the shared page rules.

`sfntwrite.ts` and `woffwrite.ts` are pure byte-builders with no PDF knowledge —
independently testable against `parseSfnt` / `sfntFromWoff` round-trips.

## Data flow — `fonts: 'embed'`

```
interpret(doc, page, sink)                     (one pass, unchanged)
  └─ glyphRun(info)                             HtmlSink
       ├─ fontRegistry?  (map / non-embeddable) → existing .f# class, real text
       └─ embedRegistry.run(info):
            for each glyph in font.decodeGlyphs(bytes):
              key  = composite ? glyph.cid : encoded code
              gid  = gidForCode(src, key, glyph.text) ?? 0
              cp   = gidToCp.get(gid)
              if cp is undefined:
                cp = assign(program, glyph.text)
                record gid → cp, cp → gid and the glyph advance
              append the character to chars
            → { cls, chars }
       └─ emit positioned spans

css():   for each embeddable fontDict:
            sfnt = replaceTable(raw, 'cmap', buildCmap(cpToGid))  (glyf / OTTO)
                 | otfFromCff(raw, buildCmap(cpToGid), metrics)  (bare CFF)
                 | buildType1Sfnt(program, type1)                 (Type 1)
            woff = sfntToWoff(sfnt)
            emit @font-face using the WOFF data URL or bundle URL
                 + .eN with the generated family and colour
```

Placement math (fast path vs. rotated/skewed transform path) is unchanged from
fixed mode — embedding changes only which `font-family` a span carries and the
characters inside it, not where the span sits.

## Error handling

A missing, unsupported or restricted font can fall back to a CSS stack
when the registry first checks it. An ordinary failure while writing
the WOFF later leaves the spans pointing at a family without a face
rule. The browser then chooses a fallback. Resource limits propagate.

If `gidForCode` cannot resolve a glyph, the registry uses glyph ID zero.
Font eligibility applies to the whole run.

## Testing

[The HTML tests](../../../test/html.test.ts) exercise the following cases.

- **TrueType, OpenType-CFF and bare CFF** — unpack the inline WOFF and
  the file referenced by the split page. In each fixture the span's `A`
  must resolve to glyph 1. Check the outline format too.
- **Private-use characters** — look up the ligature and both orders
  of the U+E000 collision in the [fixture table](../notes/2026-12-18-html-export.md#verify-the-character-map).
- **Composite fonts** — check CIDs 2 and 1 in reverse glyph order and
  [two codes for one CID](../../../test/raster-cid-encoding.test.ts).
- **fsType policy**: a restricted font (`fsType & 0x0002`) is skipped under
  `'embed'` (its runs carry a map-mode class, no `@font-face`) and embedded under
  `'embed-all'`.
- **Fallback and conversion** — a non-embedded Standard-14 font uses
  CSS stacks. For Type 1, check the converted `OTTO` font and its glyph IDs.
- **WOFF container**: `sfntToWoff` output has the `wOFF` signature, a table
  directory whose entries decompress (`zlib.inflateSync`) to the original table
  bytes, and `sfntFromWoff(sfntToWoff(x))` reproduces every table of `x`.
- **cmap format switch**: an all-BMP set emits format 4; a set including a
  codepoint > U+FFFF emits format 12.
- **Reuse** — two runs sharing one eligible `fontDict` in an entry point
  emit one `@font-face`. Two eligible dictionaries can produce separate
  rules even when they refer to one program.
- **Default unchanged**: `mode:'fixed'` with no `fonts` (and explicit
  `fonts:'map'`) produces byte-identical output to the pre-change fixed mode.

`npm run typecheck` and `npm test` both green before close.

## Delivery

Single plan against `kkh`, built bottom-up so each layer is tested before the one
above it depends on it:

1. `sfntwrite.ts` (+ `raster.ts` exports) — cmap/sfnt/OTF-from-CFF writers,
   tested via `parseSfnt` round-trips.
2. `woffwrite.ts` — `sfntToWoff`, tested via `sfntFromWoff` round-trips.
3. `htmlfontembed.ts` — `EmbeddedFontRegistry`, tested in isolation on fixtures.
4. Wire into `htmlfixed.ts` / `html.ts`; end-to-end `ToHtml` tests; README.

## Out of scope (documented in README)

- **Per-page subsetting.** The writer builds a map for the glyphs used
  but does not reduce the program to those glyphs.
- **WOFF2** — needs Brotli plus the WOFF2 `glyf` transform; disproportionate to
  this issue.
- **Semantic mode embedding.** `fonts` applies only to fixed layout.
