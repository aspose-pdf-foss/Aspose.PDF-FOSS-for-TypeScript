# Font management verification

Epic `g0ky` covers the [font inventory, embedding, replacement and rendering rules](../../../README.md#manage-fonts-in-an-existing-pdf).
Use a fresh copy for each comparison. Save and reopen after editing.
Measure page glyphs, form appearances and extracted text separately.

## Inventory and scope

For `g0ky.1`, pass the following input to `doc.AddHtml` on a new
document and save the result. Use default page geometry and no
registered folders. Keep the document open until the save finishes.

```html
<style>
  p { margin: 0; font: 12pt/16pt sans-serif }
  .next { break-before: page }
</style>
<p>Wide</p>
<p class="next">Bill</p>
```

Pass the saved bytes to the [inventory example](../../../README.md#manage-fonts-in-an-existing-pdf).
Expect two Helvetica dictionaries. Each declares and draws on just one
page. Both are Type 1 with WinAnsi encoding and no embedded program.

| Check on a fresh copy | Result on this input |
|---|---|
| `doc.EmbedFonts()` | Two `no-face` skips. |
| [`embedMissingFonts(input)`](../../../README.md#embed-missing-font-programs) | Two bundled LiberationSans records. Both reopened entries retain the Helvetica name and carry TrueType programs. |
| [`replaceFirstHelvetica(input)`](../../../README.md#replace-text-in-one-font) | One dictionary, one page, four glyphs. Page 2 still uses Helvetica. |
| `doc.ReplaceFont('Helvetica', 'Courier')` | Two matching dictionaries and eight glyphs. The reopened pages share one Courier dictionary. |
| [`previewSubstitute(input)`](../../../README.md#preview-a-font-substitution) | Two page images. A new inventory of the source still shows both Helvetica dictionaries. |

The [inventory](../../../src/fontinventory.ts) joins the validator's resource
walk with glyph events by dictionary identity. Use the [shared-resource fixture](../../../test/font-inventory.test.ts)
to distinguish `declaredOn` from `usedOn`. Inspect annotation appearances
and AcroForm defaults separately. Reacquire an entry after reopening.
Using an entry from this fixture on a blank document reports `fonts: 1`
but no edits (`85bb`).

[Compare the selected file and saved font](2026-12-18-font-sourcing.md#compare-family-and-weight-requests)
for newly authored text. Use absolute paths when checking different
working directories in one process (`4j7i`).

## Embedding checks

For `g0ky.2`, `g0ky.4`, `g0ky.7` and `g0ky.9`, compare
[standalone decisions](../../../src/embedfonts.ts) with the
[standards conversion pass](2026-12-30-archival-repair-and-invoices.md#registered-fonts).
Use `RegisterFontFolder` to supply faces. A render folder or substitution
rule alone cannot supply an embedding candidate.

| Check | Expected decision and fixture |
|---|---|
| Match by name and style | Try an exact PostScript name and a family with the wrong weight. Compare `no-face` with a found face that fails the width check. [Simple fonts](../../../test/embed-fonts.test.ts) |
| Route the outlines | Inspect `/FontFile2` for TrueType, `/FontFile3` with `/Type1C` for name-keyed CFF and `/FontFile` for Type 1. Compare a symbol face with and without a (3, 0) cmap. [Outline routes](../../../test/embed-fonts-routes.test.ts) and [Type 1](../../../test/embed-fonts-type1.test.ts) |
| Map CIDs | For Identity-H check `/ToUnicode`, collection fallback, `/W` or `/DW`, and the saved `/CIDToGIDMap`. Reject an unsafe shared descendant. [Composite fonts](../../../test/embed-fonts-composite.test.ts) |
| Locate the dictionary | Compare an indirect `object` with `pages` for a direct font. Check shared descriptors and the resources of annotations, patterns, Type 3 glyphs and form defaults. [Direct fonts](../../../test/embed-fonts-direct.test.ts) and [resource coverage](../../../test/embed-fonts-reach.test.ts) |

Read each skip with its optional `detail`. Check the face for `outlines`
or `cmap`, and the PDF for `encoding`, missing `widths`, incomplete
`usage` or a `shared` descendant. For `glyph` and `width-mismatch`,
inspect the reported character code or CID. Check that the declined
font still renders as before while a compatible neighbour embeds.
Repeat with `subset: false`. Running the pass again on a file whose
fonts are already embedded should give two empty arrays.

## Replacement checks

For `g0ky.3`, compare the [replacement tests](../../../test/font-replace.test.ts)
with the two-page input above. Use `visitContent` for actual glyph origins.
On page 1 the original x positions are 78, 89.328, 91.992 and 98.664 pt.
Courier with `positions: 'keep'` preserves all four. The extraction gap
after W gives `W ide` and `Search('Wide')` returns no hit (`akr3`).
With `'natural'` the positions are 78, 85.2, 92.4 and 99.6 pt, and the
literal search succeeds.

- **Fields (`g0ky.5`).** In the [Hello field](../../../test/font-replace-forms.test.ts)
  fixture, `doc.Fonts` is empty. Replacing Helvetica by name with
  Times-Roman rewrites five glyphs, one appearance and two default
  appearance strings. For an embedded target, expect the existing
  defaults to remain. In a separate copy write the Helvetica dictionaries
  directly in the normal appearance and AcroForm resources, save and
  reopen. The name lookup misses both while embedding identifies them
  (`79lg`).
- **Patterns and glyph procedures (`g0ky.8`, `g0ky.11`).** Check the
  [standalone targets](../../../test/font-replace-unwalked.test.ts) once
  per shared stream. A pattern without resources can borrow one dictionary.
  Multiple lenders can give a `pattern` refusal. A Type 3 font without
  its own resources can give `type3-glyph`. Shared forms needing different
  rewrites can split. A conflict remaining after the split attempts gives
  `shared-form`. Check `refused[].annotation` and `part` to locate the target.
- **Vertical text (`g0ky.8`, `g0ky.10`).** An embedded target supports
  [Identity-V](../../../test/font-replace-vertical.test.ts). Check the
  [vertical forms](../../../test/font-replace-vert-forms.test.ts) with
  `vrt2` before `vert`, and compare explicit `/W2` with the default metrics.
  A Latin Standard-14 target yields a `vertical` refusal.

For a mixed-script check, use a single [Nimbus Sans stylesheet face](../../../README.md#check-a-stylesheet-font-across-a-page-break)
on the two pages, keeping Wide and changing Bill to Δοκιμή. Replace
NimbusSans-Regular with Courier. Page 1 changes. The six Greek codes
stay in the original font on page 2 and appear in `undrawable`.
Repeat with Liberation Sans from `fonts/LiberationSans-Regular.ttf`
loaded by `doc.AddFont` in `fallbackFonts`. All ten glyphs now change.
Courier is declared on both pages but used only on page 1. Check that
an embedded target receiving no glyphs leaves no referenced empty
font dictionary.

## Compare render font sources

For `lqcs`, use fresh documents without a handler or rules. The
[rendering tests](../../../test/render-fonts.test.ts) supply fixed
faces and avoid host-dependent results. Run the independent
[authoring checks](2026-12-18-font-sourcing.md#check-file-selection)
to distinguish the two registration lists.

```sh
npm test -- test/type0-substitute.test.ts test/render-fonts.test.ts test/fontsubst.test.ts test/symbolic-box.test.ts test/font-substitution-rules.test.ts
```

For `lqcs.2` and `lqcs.5` pass this input to
[`compareRenderFace`](../../../README.md#supply-fonts-for-rendering).

```ts
import { readFileSync } from 'node:fs';
import { buildSimpleTextPdf } from './test/helpers/build-text-pdf.js';

const input = buildSimpleTextPdf('BT /F1 48 Tf 20 100 Td (ABCD) Tj ET', {
  baseFont: 'LiberationSans-Bold',
});
const face = readFileSync('test/fixtures/fonts/LiberationSans.dfont');
const { before, after } = compareRenderFace(input, face, 1);
```

Count pixels where any RGB channel differs from 255 using the
[PNG helper](../../../test/helpers/decode-png.ts). Compare each source
on its own with the same input and scale 1.

| Source | Nonwhite pixels | Result |
|---|---:|---|
| No registration | 1,902 | Bundled regular face |
| `RegisterFontFolder('test/fixtures/fonts')` | 1,902 | Authoring folders leave this render unchanged |
| `RegisterRenderFontFolder('test/fixtures/fonts')` | 2,523 | PostScript name selects Bold |
| `AddRenderFont(face, { faceIndex: 1 })` | 2,523 | Same Bold face supplied directly |

Both captures return `ABCD` at `[20, 100, 153.344, 148]`, rounded to
three decimals. The `ToSvg()` string and full `Save()` bytes also
match before and after registration on this fixture. A display change
alone should leave the PDF font inventory unchanged. Test system
directories separately with `RegisterRenderSystemFonts()` and record
the host's installed faces if comparing pixels.

For byte sources, try index 99 on the four-face suitcase, then a
three-byte input `[0, 1, 2]`. Both raise `PdfParseError` at registration.
[The source tests](../../../test/render-fonts.test.ts) also choose a
nonzero collection face and check that byte records precede folders.

### Compare CIDs and Unicode

For `lqcs.1`, use [the Type 0 fixture](../../../test/type0-substitute.test.ts).
Show CIDs 0x21–0x24 mapped to `ABCD` at (20, 100) and size 48.
The bundled face paints 1,918 pixels. The extracted box reaches
x = 212 because this PDF uses different advances from the simple
font above. Compare a single CID 0x41 mapped to U+4E00 with an
actual Latin `A`. Missing CJK outlines should leave a thin box.

For `lqcs.3`, omit `/ToUnicode` and compare `Japan1` and `Identity`
in the [coverage tests](../../../test/fontsubst.test.ts). Starting
at CID 1, `wantedCodepoints` probes every 61st CID through 20,000
until the sample reaches 256 distinct code points. Japan1 gives
256, including 152 in U+4E00–U+9FFF. Identity gives none. A usable
`/ToUnicode` sample takes precedence. [CJK mapping and positioning](2026-12-17-cjk-text.md)
can be tested separately from outline selection.

### Check coverage before and after filtering

In the [four-CID test](../../../test/render-fonts.test.ts), use a missing
base name and map CIDs 0x41–0x44 to U+4E00–U+4E03. Supply a synthetic
MS Mincho face with the CJK range bit set. Map the first `n` characters
to glyph 1, a filled rectangle. Compare the same run across fresh
documents.

| Characters covered | Selected face | Nonwhite pixels |
|---:|---|---:|
| 0, no registration | Bundled fallback with placeholder boxes | 1,120 |
| 1 | Bundled fallback | 1,120 |
| 2 | MS Mincho | 3,280 |
| 3 | MS Mincho | 4,360 |
| 4 | MS Mincho | 5,440 |

With `/BaseFont /MS-Mincho` the named one-character face wins even
beside a differently named face covering all four. That run paints
2,200 pixels. In all cases `一丁丂七` occupies `[20, 100, 212, 148]`.
Count pixels as well as positions because both boxes and glyphs
leave ink.

- **Mixed ranges (`ula8`).** Use [`buildNamedFont`](../../../test/helpers/build-sfnt.ts)
  with `cmap: [[0x2e80, 1], [0x2e81, 1]]`, `family: 'Radicals'` and
  `unicodeRange: [0, 0x08000000, 0, 0]`. For a missing base name,
  those two radicals alone select the face. Adding U+0041 to the
  sample skips the character map check. The range filter recognises
  Latin and has no row for the radicals. The face still covers two
  of the three characters.
- **Type 1 bytes (`bovn`).** Change the simple font above to `Unknown`.
  `NimbusSans-Regular.t1` and the OTF both cover 218 of 219 sampled
  characters. The converted Type 1 face has zero range words and
  reports `NimbusSans-Regular` as its family. Automatic matching and
  a rule naming `Nimbus Sans` both leave 1,902 pixels. A rule naming
  `NimbusSans-Regular` gives 2,015, as does automatic matching with
  the OTF. Compare [authoring from the same file](2026-12-18-font-sourcing.md#check-the-type-1-character-map).

### Check symbols with and without render sources

For `lqcs.4`, use [`buildDescriptorFontPdf`](../../../test/symbolic-box.test.ts)
with `Wingdings-Regular`, `flags: 4`, no encoding and `(lmno)` at
48 points. Without registrations, the placeholder outlines cover
775 pixels. Adding `WinAnsiEncoding` or changing the flags to 36
gives 1,341 pixels. These controls distinguish the encoding and
Nonsymbolic checks from the Symbolic bit alone.

Repeat the original case after registering the fixture folder for
rendering or supplying Liberation Sans Regular bytes. The result
matches the Helvetica PNG byte for byte (`wfhh`). An unrelated
coverage match can bypass the placeholder check. Registering only
an authoring folder preserves the 775-pixel result.

## Substitution checks

Compare positions before and after removing a font program.
The [partial-width case](2026-12-17-font-recovery-and-postscript.md#check-widths-before-removal) loses
an advance while retaining the same extracted characters.

For `g0ky.6`, add a Helvetica-to-Times rule and log requests from a
handler returning `undefined`. Render both original pages twice.
The two dictionaries produced two calls in total. The sample for each
had 219 code points even though each page drew only four letters.
Clear the rules and render again. The handler remains installed and
receives two more calls. The pixels change, and the saved font names
and extracted words stay the same. Pass `undefined` to the setter to
remove the handler.

See [substitution tests](../../../test/font-substitution-rules.test.ts)
for a handler returning bytes, a missing face, a thrown error and the
rendering paths that consult the handler. For missing characters during
HTML import, [change the input font and repeat the import](2026-12-18-html-import.md#recover-missing-text).

## Run locally

```sh
npm test -- test/font-inventory.test.ts test/embed-fonts test/conversion-fonts.test.ts
npm test -- test/font-replace test/font-substitution-rules.test.ts
npm test -- test/type0-substitute.test.ts test/render-fonts.test.ts test/fontsubst.test.ts test/symbolic-box.test.ts
```
