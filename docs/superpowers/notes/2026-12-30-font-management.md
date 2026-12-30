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

## Substitution checks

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
```
