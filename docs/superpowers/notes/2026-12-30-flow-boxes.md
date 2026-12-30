# Flow boxes and border placement

For `blw2.1` and `blw2.2`, run [the sidebar and pull-quote example](../../../README.md#place-a-sidebar-and-a-pull-quote).
Open the bytes returned by `makeCalloutPage()`. Inspect `GetPaths()`
for painted edges, `GetTextFragments()` for positions and
`ToHtml({ fragment: true })` for reading order. The [showcase](../../../examples/feature-showcase/flowshowcase.ts)
also floats portraits and places formula cards and quotes in the flow.

```sh
npm test -- test/floatbox.test.ts test/floatbox-decor.test.ts test/flow.test.ts test/floatstack.test.ts test/flow-float-content.test.ts
```

## Follow the text down the column

The Letter page has two 258 pt columns. The first runs from x = 36 to
294. Measure the saved page in points, with y increasing upwards.

| Item | Expected position |
|---|---|
| Sidebar | Bounds `[36, 705.2, 126, 756]`. Two 14.4 pt lines, 6 pt between them and 8 pt of padding above and below give 50.8 pt. |
| Body | Both lines begin at x = 132, leaving 6 pt beside the sidebar. |
| Pull-quote | The top is 697.2 after clearing the sidebar and taking 4 pt each for paragraph and box spacing. The text begins at x = 46. |
| Following paragraph | The text begins at x = 36. Its top is 648.2, below the quote by 4 + 6 + 4 pt for box spacing, `spaceAfter` and paragraph spacing. |

Check that the bold label and date each occupy one paragraph in
semantic HTML. The italic quote follows the body, which wraps after
“nests”. In a tagged flow [each image added to a box](../../../src/floatbox.ts)
gets its own `Figure`. A text-only box needs no figure tag.

## Change only the border

Use the quote from the example. For a check independent of pagination,
draw it with `quote.paintAt(page, 36, 697.2)` on a fresh Letter page
for each setting. Save and reopen. Compare the stroke path's `bbox`,
which measures the centre line of the 2 pt stroke.

| `border.sides` | Stroke bounds in points |
|---|---|
| Omitted or `'all'` | `[37, 663.2, 275, 696.2]` |
| `{ left: true }` | `[37, 663.2, 37, 696.2]` |
| `'none'` | No stroke |

All three give a content width of 220 and a height of 35. The quoted
text starts at (46, 675.2). Removing `border` altogether frees 4 pt
across the width and moves the text left by 2 pt. Check [edge selection](../../../src/bordersides.ts)
separately from [rounded corners and layered backgrounds](../../../test/floatbox-decor.test.ts).

## Check clearance and overflow

For side floats, [check how stacking and deferral affect reading order](2026-12-30-flow-layout.md#compare-stacked-and-deferred-floats).
When adding pictures, [compare foreground and background limits](2026-12-30-flow-layout.md#compare-image-limits).

The callout can cover an existing sidebar (`y4zw`). Use solid
backgrounds to make their intersection measurable. Run twice on
fresh documents and compare the two fill rectangles after saving.

```ts
import { Document, PageFormat } from '@asposefoss/pdf';

export function checkClearance(clear?: 'both') {
  const doc = Document.New();
  try {
    const flow = doc.NewFlow({
      format: PageFormat.custom(300, 300), paragraphSpacing: 0, tagged: true,
      marginLeft: 30, marginRight: 30, marginTop: 30, marginBottom: 30,
    });
    const side = doc.NewFloatingBox({
      width: 90, padding: 8, spacing: 6, background: [1, 0, 0],
    }).AddParagraph('Side').AddParagraph('More');
    const block = doc.NewFloatingBox({
      width: 200, padding: 8, background: [0, 1, 0],
      border: { width: 2, color: [0, 0, 0], sides: { left: true } },
    }).AddParagraph('Callout');
    flow.AddFloatBox(side, 'right').AddFloatingBox(block, { clear }).Render();
    return doc.Save();
  } finally {
    doc.Close();
  }
}
```

The sidebar occupies `[180, 219.2, 270, 270]`. Only 144 pt remain
beside it. With no clearance the second fill is `[30, 235.6, 230, 270]`,
covering 50 pt of the sidebar. With `'both'` it is `[30, 184.8, 230, 219.2]`
to one decimal place. [BoxElement.place](../../../src/flow.ts) tests height
and draws at the requested width.

For the height limit, use a single box of width 200 with a solid fill,
padding 8, no border and one paragraph with `leading: 250`. Its 266 pt
height exceeds the full column by 26 pt. A side float makes `Render()`
throw on the empty column. An in-flow box draws down to y = 4.
Use [the two-column test](../../../test/flow.test.ts) to check a box
that fits a fresh column but needs more room than the current one has.
