# Verify layer visibility, usage and flattening

For `q1g2`, compare the [default view](../../../README.md#check-what-a-layer-hides)
before edits, after a configuration change and after reopening a full save.
Use [the removal checks](2026-12-19-layer-removal.md) for deleting one layer
while the others remain editable.

```sh
npm test -- test/optional-content- test/ocg.test.ts test/ocusage.test.ts
```

## Compare painting and extraction

The [render fixture](../../../test/helpers/build-ocg-render-pdf.ts)
defines `OCVis` and `OCHid` on a 200 × 200 page. The default configuration
turns the second group off. Keep a visible control in every comparison.

| Check | Expected observation |
|---|---|
| [Marked sections](../../../test/optional-content-render.test.ts) (`q1g2.1`) | Hidden paint disappears. A visible child inside a hidden section stays hidden. Paint between the inner and outer `EMC` checks the nesting. A clip set with `W f` still limits later drawing. |
| [Object bindings](../../../test/optional-content-objects.test.ts) (`q1g2.2`) | Set `/OC` directly on a Form, image or annotation without an enclosing section. Toggle the group and compare raster and SVG output. Check visible annotation appearances separately from stored annotation text. |
| [Read and edit paths](../../../test/optional-content-extract.test.ts) (`q1g2.3`, `q1g2.8`) | Compare text, structured blocks, paths and search hits with and without `includeHidden`. Check untagged HTML, Markdown and DOCX and the tagged structure read. Replacement and redaction still reach hidden words. |
| [Text position](../../../test/optional-content-render.test.ts) (`q1g2.7`) | Put visible text after hidden text in one `BT … ET` without resetting the pen. Compare its position with a `3 Tr` control and with the preceding run deleted. A positive `TJ` adjustment moves the next glyph left. |

When the catalog lacks `/OCProperties`, check that rendering and reading
leave the file unmodified. Inspect `Layers` and `Configs` without accessing
`Default`, which can create the missing dictionary.

## Compare an event with a preset

Run [the usage example](../../../README.md#configure-layer-usage) on a
visible Draft layer. Inspect `ResolveForEvent('Print')` before applying it.
The preview reports Draft off while `draft.Visible` stays true. Applying
Print returns Draft once. Repeating the call returns an empty list.
Reopen the saved PDF and apply the Screen snapshot to restore the prior
visibility. Check these independent cases as well.

- [Usage tests](../../../test/optional-content-usage.test.ts) (`q1g2.4`)
  include a group with `/Usage` and no applicable `/AS` entry. Keep the
  configured state opposite the declaration so an incorrect application
  changes the answer. Check [both zoom limits](../../../test/ocusage.test.ts)
  and an absent context.
- [Configuration tests](../../../test/optional-content-config.test.ts)
  (`q1g2.5`) compare both `GetText` and `ToImage` after applying a preset.
  Verify that an omitted override clears the old one and the named preset
  survives. The preset copies `/AS` and shares each layer's `/Usage`.
  Changing the declarations later can change the preset's event preview.

## Compare the flattened page

Use [the flattening tests](../../../test/optional-content-flatten.test.ts)
for `q1g2.6`. Compare the layered input with a fresh document opened from
`Save({ incremental: false })` after [flattening](../../../README.md#flatten-the-default-view).
Check a section split across two page streams. For Forms, tiling patterns,
Type 3 glyph procedures, soft masks and annotation appearances, keep the
fixture's local property names distinct from the page's. Verify both the
pixels and the resource entries. Repeat the visible and hidden block case
through PDF/A-1b conversion.

The following probes use `buildOcgRenderPdf`. These observations describe
open issues. A zero `unresolved` count cannot establish visual equivalence.

| Input | Observation |
|---|---|
| `BT /F1 24 Tf 20 100 Td /OC /OCHid BDC (HIDDEN) Tj EMC (V) Tj ET` | The left edge of `V` in `GetTextFragments()` moves from 111.992 to 20 points (`tvaw`). |
| `/OC /OCHid BDC 0 0 100 200 re W f EMC 1 0 0 1 60 0 cm 0 0 1 rg 0 50 100 100 re f` | Pixel (125, 100) changes from white to blue. The deleted clip formerly restricted the blue fill (`tvaw`). |
| `/Fm0 Do` with `{ formOc: '6 0 R' }` | The Form loses its visible `/OC` binding while `pagesChanged` stays zero (`10nw`). |
| Add a blank signature field to the page before flattening | `UnsupportedFeatureError` describes the document as signed even when the field is empty (`57ig`). |

## Check a region across a layer boundary

For `hi7o`, open a fresh render fixture with this single page stream.

```text
/OC /OCHid BDC BT /F1 10 Tf 20 150 Td (Hidden) Tj ET EMC
BT /F1 10 Tf 20 130 Td (Visible) Tj ET
```

Before editing, `GetText()` returns `Visible`. Call
`doc.CreateStructTree().Append('P').MarkContent(doc.Pages[0], [0, 120, 190, 170])`.
The returned ID is 0. The paragraph opens inside the hidden section, so the
original `EMC` now closes the paragraph. The layer remains active over the
second line. After a full save and reopen, page and tree text are both empty.
`GetText({ includeHidden: true })` still finds both words. Reverse the two
lines in the stream as a control. The visible word then survives.
For ordinary selections see [the region checks](2027-01-01-tag-existing-content.md#check-a-manual-selection).
