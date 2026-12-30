# Verify multi-column flow layout

Run the [dispatch example](../../../README.md#build-multi-column-flow-layouts)
for `db7v`. Repeat with `compressed: true` alongside `linearized: true`.
Use a fresh flow for each render. The [Fast Web View checks](2026-12-24-fast-web-view.md#check-a-paginated-flow)
cover the physical layout of these same two pages.

```sh
npm test -- test/flow.test.ts test/floatstack.test.ts test/floatbox.test.ts test/flow-float-content.test.ts test/readme-api.test.ts
```

## Follow the column breaks

For geometry, text and heading placement (`db7v.1`, `db7v.2`, `db7v.6`),
open the returned bytes and inspect each fragment's first coordinate
pair. Use semantic HTML to check the order a tag-aware reader sees.

```ts
import { Document } from '@asposefoss/pdf';

export function inspectDispatch(bytes: Uint8Array) {
  const saved = Document.Open(bytes);
  try {
    return saved.Pages.map(page => ({
      positions: page.GetTextFragments().map(f => [f.text, f.quad[0], f.quad[1]]),
      html: page.ToHtml({ fragment: true }),
    }));
  } finally {
    saved.Close();
  }
}
```

On the 380 × 200 pt page the two columns begin at x = 20 and 200.
The first seven lines use 140 of the 160 pt available. With a 12 pt
font and 20 pt leading, the first baseline is at y = 168.

| Change to the example | Position of “Dispatch” | Where the following content starts |
|---|---|---|
| None | (200, 168) | “Collect at noon.” at (200, 148). The break sends the list to page two. |
| Set `keepWithNext: false` on this heading | (20, 28) | The paragraph moves alone to (200, 168). The list starts on page two. |
| Remove the final order line instead | (20, 48) | Both fit. The paragraph begins at (20, 28) and the break starts the list in column two on page one. |

A plain `GetText()` can put text on matching baselines together.
In tagged HTML the entire order precedes the `h2`, followed by the
collection time. See [the layout tests](../../../test/flow.test.ts)
for a heading at column start, an explicit break after the heading
and the per-heading override of `keepHeadingsWithNext`.

## Check list numbering and style

For `db7v.3`, `db7v.7` and `db7v.8`, inspect page two of the unmodified
example. The outer `ol` starts at 3. Its first `li` contains the bold
“Inspect crates” paragraph and a nested `ul`. The two children belong to
that list. “Sign receipt” is the second outer item, numbered 4.

| Text | x in points | y in points |
|---|---:|---:|
| Inspect crates | 34.674 | 169 |
| Check seals | 44.024 | 151.8 |
| Count labels | 44.024 | 134.6 |
| Sign receipt | 34.674 | 117.4 |

Both ordinals start at x = 20. The extra child indent of 9.35 pt
comes from a 0.35 em vector marker and a half-em gap at 11 pt.
The 17.2 pt baseline step includes 4 pt of item spacing. The ring
bullets are paths, so searching text fragments for their glyphs would
miss them. [List construction](../../../src/flow.ts) measures markers
by depth before assigning per-item indents and gaps.

## Move a picture intact

For `db7v.5`, keep the seven order lines. Replace the heading, paragraph,
break and list with
`flow.AddImage(data, { width: 100, align: 'center', alt: 'Sample' })`
and render. Try [the GDI+ BMP](../../../test/fixtures/bmp/gdi-24bpp.bmp)
and [the libtiff image](../../../test/fixtures/tiff/libtiff-deflate-pred.tif)
without specifying `format`. Both have a 5:3 aspect ratio.

Only 20 pt remain in column one. In each saved file, the image matrix
`100 0 0 60 230 120 cm` places the picture at the top centre of column
two. Check the surrounding `Figure` and its alternative text separately.
The [image tests](../../../test/flow.test.ts) also exercise the height
clamp when even an empty column is too short. Use [page placement](../../../README.md#insert-images)
to compare individual TIFF frames.

## Compare image limits

Open a one-page PDF with
`{ limits: LoadLimits.defaults.with({ maxImagePixels: 1 }) }`.
Use a fresh copy for each call and the 2 × 1 PNG from
[`buildPngRgb()`](../../../test/helpers/build-embed-images.ts).

| Operation | Observed on 30 December 2026 |
|---|---|
| `doc.Pages[0].AddImage(data, [0, 0, 50, 25])` | `ResourceLimitError` at two pixels |
| `doc.NewFloatingBox({ width: 100 }).AddImage(data)` | Same error |
| `doc.NewFlow().AddImage(data).Render()` | Renders and saves |
| `doc.NewFloatingBox({ width: 100, backgroundImage: { data } }).AddParagraph('test')` | Renders and saves via `AddFloatingBox` |

The last two paths use the defaults in [`buildImageXObject`](../../../src/imageembed.ts)
(`zy7y`). Inspect the input separately when relying on a smaller limit.

## Compare stacked and deferred floats

For `db7v.4`, `db7v.9` and `db7v.10`, start with the [sidebar example](2026-12-30-flow-boxes.md).
Compare these cases in [the flow tests](../../../test/flow.test.ts).

- Place a float on each side. Compare both insets at the same height.
  Clear the shallower side and check that the other still narrows the
  text. For two stacked floats on one side, clearance reaches the lower
  bottom. [The geometry tests](../../../test/floatstack.test.ts) isolate
  these calculations from painting.
- Use the 400 × 300 pt deferred-float case. Fourteen 12 pt lines with
  thirteen 6 pt gaps need 246 pt. After the first line and the leading
  gap for the box, only 242 of 260 pt remain. Both FIRST and AFTER
  stay at x = 20. X1 starts at x = 210 in the next column. In a tagged
  document the deferred box follows AFTER in structure order.
- Omit AFTER. The pending box must still appear. Compare this with
  [a block that clears an earlier float](2026-12-30-flow-boxes.md#check-clearance-and-overflow).
  An in-flow block advances the following content with it.
