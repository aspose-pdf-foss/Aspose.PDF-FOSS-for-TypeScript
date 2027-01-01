# Layer removal and membership cleanup

Issues `10p` and `lzf` cover membership dictionaries and direct layer
references. Start with [removing one layer](../../../README.md#remove-a-layer-and-its-content).
The example reopens with only `Final` in the layer list and one path even
when the path reader includes hidden content. For a visibility-only
change, keep the layer and set `Visible` instead.
To discard the controls for every layer, [check the flattened view](2027-01-01-optional-content.md#compare-the-flattened-page).
Compare later text positions and clips even when every operand resolves.

The QR example only tests the symbol. Run the [EAN-13 control](2026-12-18-authoring.md#barcode-layer-removal)
to check the separate caption (`l2x9`). An empty image list does not
establish that the number is gone.

## Run locally

```sh
npm test -- test/ocg.test.ts test/optional-content-config.test.ts test/limits-graphs.test.ts test/actions.test.ts test/outline-actions.test.ts
```

## Check authored layers

For `hz2`, reopen both outputs of the [nested layer example](../../../README.md#check-nested-layers-after-saving).
`Layers` follows the flat `/OCGs` list. Read the default `/Order`
separately. In terms of names, it is `[Review, [Proof, Draft]]`.
`Review` has no drawing. `Proof` retains both `View` and `Design`
intents. Each rectangle has a separate `/OC` marked block whose
property resolves to its layer in `/Resources /Properties`.

| Copy | Visible group | RGB at (30, 30) | RGB at (90, 30) |
|---|---|---|---|
| `makeProof()` | Proof | 255, 0, 0 | 255, 255, 255 |
| `draftCopy` | Draft | 255, 255, 255 | 0, 0, 255 |

Use `ToPixels({ scale: 1 })` on the 120×60 page. Both results keep
`Review` hidden. Compare [conversion with and without layer preservation](2026-12-18-standards-and-document-properties.md#compare-pdfx-repairs)
before sending a copy to print.

To check imported panel order, create `Top` and its child `Branch`.
Replace the child array with an indirect reference to the same array
and reopen. Add `Leaf` under `Branch`. A direct array gives
`[Top, [Branch, [Leaf]]]`. With an indirect array the writer appends
`Leaf` at the root (`pn6k`). Compare the [group tests](../../../test/ocg.test.ts)
and [graphics resource checks](../../../test/graphics.test.ts).

## Default and named visibility

For `ac0`, use [`buildOcgPdf()`](../../../test/helpers/build-ocg-pdf.ts)
with the [visibility example](../../../README.md#change-layer-visibility).
The [layer tests](../../../test/ocg.test.ts) start with three groups.

| Layer | Default view | Print preset |
|---|---|---|
| Layer A | On by default | Explicitly on |
| Layer B | Explicitly off | Off by default |
| Layer C | On and locked | Off by default |

1. Call `print.SetVisible(b, true)` and check that `b.Visible` remains
   false. Save the default as `Screen` before applying `Print`.
2. Reopen the result. Layer B should be visible in the default view and
   in `Print`, and hidden in `Screen`. Check that later changes to the
   default leave the snapshot intact. The [configuration tests](../../../test/optional-content-config.test.ts)
   also compare rendering and extraction before and after applying a preset.
3. On a fresh copy toggle B in the default, add `Screen` and remove C.
   Reopen classic and compressed saves. Both must list A and B, show B
   and retain both named configurations. Check the nested marked blocks
   separately by removing B alone and then A alone on fresh copies.

With no `/OCProperties`, listing `Layers` and `Configs` returns empty
arrays. Reading `Default` can create the missing dictionaries. Use
`defaultConfigIfPresent()` internally for read-only rendering.

### Add a layer after applying a preset

For `x40f`, repeat steps 1 and 2, adding a layer after
`oc.ApplyConfiguration(print)` and before saving. Applying `Print`
copies its `'OFF'` base state into the default. The `Screen` snapshot
has an `'ON'` base state.

```ts
const review = oc.AddLayer('Review', { visible: true });
console.log(review.Visible);  // false on 492ffa2f
review.Visible = true;
```

Reopen both classic and compressed saves. Reacquire the handles from
the reopened document. Read `Visible` for the default and `IsVisible`
on each named preset.

| Layer | Default | Print | Screen |
|---|---|---|---|
| Layer A | On | On | On |
| Layer B | On | On | Off |
| Layer C | Off | Off | On |
| Review | On | Off | On |

Omit the assignment to `review.Visible` and only the default result for
Review changes to off. [`AddLayer`](../../../src/ocg.ts) writes an explicit
override for `visible: false` only. The new group also appears in the
document-wide list used by older presets, so each preset can answer for
a layer created after the snapshot. See [the visibility workaround](../../../README.md#add-layers-and-assign-content).

## Check shared XObjects

For `647`, open [the three-Form fixture](../../../test/helpers/build-ocg-do-pdf.ts)
and remove `Layer B`. Inspect the page's `/Resources /XObject` and decoded
content in [the layer tests](../../../test/ocg.test.ts).

| Form | Before removal | After removal |
|---|---|---|
| `Fm0` | Its own `/OC` points to B. | The unconditional draw, resource and object are gone. |
| `Fm1` | Only a block for B invokes it. | The block is gone and no remaining draw needs the object. Its entry and object are gone too. |
| `Fm2` | A block for B and an unconditional draw both invoke it. | One `/Fm2 Do` and its resource survive. |

Before saving, resolve the old references to confirm the first two
objects are gone. Reopen a full save and look up the names again.
Only `Fm2` should still resolve to a stream.
The README exercises the image case with a directly bound raster QR
mask. Its image count changes from one to zero.

Repeat with two independent variants of the fixture. Save each variant
and reopen it before removing B. Check both ordinary and compressed
full output.

| Additional use of `Fm1` | Result after removing B |
|---|---|
| A second page draws the same object with `/Alias Do` | Page 1 keeps the names `Fm1` and `Fm2` but draws only `Fm2`. Page 2 still draws `Alias`. Each page has one path. |
| A square annotation outside B has `/AP /N` pointing to `Fm1` | The annotation survives, but its normal appearance no longer resolves to a stream (`76s1`). |

For the second variant use a square at `[60, 60, 110, 110]` and replace
its `/AP` with a dictionary whose `/N` holds the original `Fm1` reference.
Check the appearance before and after the call. The [surviving draw scan](../../../src/ocg.ts)
starts at page content and follows invoked Forms. An annotation can
own an appearance without drawing it in the page stream.

## Check layer ownership

Create two Letter documents. Add one layer to each, named `Local` and
`Foreign`. Both groups can receive the same object number. Use a fresh
pair for each operation.

- Draw a raster QR on `Local`, then pass `Foreign` to the first document's
  `RemoveLayer`. The local layer and QR disappear (`mhn8`).
- Place the QR in the first document using `{ render: 'raster', layer: foreign }`.
  The reopened image's `/OC` identifies `Local` (`2io5`).
- Hide `Local` and use `BeginLayer(foreign)` for a red rectangle in
  the first document. The rectangle follows `Local` after saving.
  In a separate run `AddLayer('Kid', { parent: foreign })` puts `Kid`
  under `Local` in the panel (`uzhf`).

Obtain each handle from the destination document's own `OptionalContent`.
After saving, compare references within the reopened document because
the writer can renumber objects.

## Remove a marked block from a shared Form

Start with [`buildOcgXObjectPdf()`](../../../test/helpers/build-ocg-xobject-pdf.ts)
and run the [single-draw example](../../../README.md#remove-a-marked-block-inside-a-form)
for `gvu`. The Form maps `OC0` to Layer A (red) and `OC1` to Layer B
(blue). Reverse those mappings in the **page** `/Properties` and draw
the same Form twice with `q /Fm0 Do Q q 1 0 0 1 100 0 cm /Fm0 Do Q`.
Save and reopen before each trial.

Hide the selected layer. `GetPaths()` returns two paths and
`GetPaths({ includeHidden: true })` returns four. Remove it, make a
full save and reopen. Both counts are now two. Check `ToPixels({ scale: 1 })`
on the 400-point page, counting rows from the top.

| Removed | Columns 10 and 110, row 390 | Columns 40 and 140, row 360 | Surviving block |
|---|---|---|---|
| Layer A | White | Blue | `/OC /OC1 BDC … EMC` |
| Layer B | Red | White | `/OC /OC0 BDC … EMC` |

Classic and compressed saves gave the same result. Both page calls
survive. [The removal walk](../../../src/ocg.ts) visits each indirect
Form once by object number and rewrites its stream in place. It resolves
the block against the Form's own properties and skips nested `BMC`
and `BDC` content through the matching `EMC`. [Inspect the property
dictionary separately](#check-properties-outside-the-page-cleanup)
because the old key can still resolve to null (`okk9`).

## Check a nested Form

For `7kf`, use [the nested fixture](../../../test/helpers/build-ocg-nested-xobject-pdf.ts).
The page calls `/Fm0 Do`. The outer Form calls `/Inner Do`. Only the
inner Form has `/OC 7 0 R`, a direct reference to Layer B. There is no
`BDC` block to remove. The [public example](../../../README.md#check-a-layer-inside-a-nested-form)
explains why checking page content alone misses this case.

```sh
npm test -- test/ocg.test.ts -t "nested Form XObject bound by /OC"
```

1. Keep the original `Inner` reference. Remove Layer B, resolve `Fm0`
   again and inspect its own `/Resources /XObject`. Expect no `Inner`
   entry, no `/Inner Do` in its decoded stream and `null` when resolving
   the original inner reference. Clearing `/OC` alone would expose the
   blue rectangle.
2. Reopen `doc.Save()`. Locate `Fm0` by name because the writer can
   renumber objects. It still exists, its nested resource dictionary
   still lacks `Inner` and the layer list contains only Layer A.
3. Compare a [shared XObject](#check-shared-xobjects) drawn inside and
   outside a removed block. Its surviving draw keeps that resource alive.
   A surviving XObject bound through a matching `/OCMD` loses the binding.

Hide B with `layer.Visible = false` before removal. Compare the lengths
of `GetPaths()` and `GetPaths({ includeHidden: true })` and sample
column 20, row 380 of `ToPixels({ scale: 1 })` on this 400-point page.
Repeat with an indirect `/OCMD` containing `/OCGs [B]` as the inner
Form's binding. Both inputs start white with zero visible paths and
one path including hidden content. Classic and compressed full saves
give the same results after reopening.

| Binding before removal | Decoded outer Form after removal | Visible / all paths | Pixel |
|---|---|---|---|
| Direct reference to B | `q Q` | 0 / 0 | White |
| Membership dictionary | `q /Inner Do Q` | 1 / 1 | Blue |

### When a Form uses page resources

Move `Inner` into the page's XObject dictionary and delete the outer
Form's `/Resources`. Save and reopen before removing B. For the direct
binding, the rectangle disappears but the outer Form still calls
`/Inner Do` with no resource to resolve.

For a visible failure, start again with that layout. Remove the inner
Form's `/OC`, bind `/L` to B in the page's `/Properties` and set page
content to `/OC /L BDC /Inner Do EMC q /Fm0 Do Q`. With B hidden the
unconditional nested call still paints blue (one visible path out of
two). After removal the sample turns white and both path counts drop
to zero. [The removal walk](../../../src/ocg.ts) follows the outer
Form's own resources and misses the surviving use of the page entry
(`k8zv`). Keep a copy with B hidden for comparison.

## Check a direct layer reference

Issue `lzf` shipped in `b66f8736`. In [the two-layer fixture](../../../test/helpers/build-ocg-pdf.ts)
the page's `/Resources /Properties` maps `/MC0` straight to Layer A and
`/MC1` straight to Layer B. Neither value needs an `/OCMD`.

1. Save Layer B's reference and pass its handle to `RemoveLayer`.
2. Before saving, check that `/MC1` is absent, `/MC0` remains and the
   old B reference resolves to null. Removing the `/OC /MC1 BDC` block
   alone would leave a dangling resource.
3. Save and reopen. Check that `/MC1` is still absent and `/MC0` resolves
   to Layer A. The [full writer](../../../src/serialize.ts) maps an
   unresolved reference to PDF null. Test that the key is absent with
   `has('MC1')` because resolving a missing key can also return null.

The [regression cases](../../../test/ocg.test.ts) remove B here and
remove A in the following membership test.

### Check unused names on another page

Start with the [line chart](../../../README.md#export-a-line-chart-on-a-layer).
Before saving, add a second Letter page and a layer named `Other`. Draw
a filled rectangle inside `BeginLayer(other)` and `EndLayer()` on that
page and call `apply()`. Both pages now have a property named `OC0`.
The first points to `Trend` and the second to `Other`.

In the fixture, resolve each page's `Resources.get('Properties')` with
`doc.resolve`. Add an unused key `Alias` pointing to `trend.Ref` in
**both** dictionaries. Save and reopen before removing `Trend` by its
new handle. There are no membership dictionaries in this example.

| Page | Keys before removal | Keys afterward | Paths including hidden ones |
|---|---|---|---:|
| 1 | `OC0`, `Alias` | None | 0 |
| 2 | `OC0`, `Alias` | `OC0` pointing to `Other` | 1 |

Check the keys in memory and after reopening classic, compressed,
balanced and incremental saves. All four gave the same current page
resources. The [cleanup pass](../../../src/ocg.ts) compares references
across pages even when no path uses the alias. An [incremental append](../../../README.md#save-an-incremental-revision)
still contains the original revision.

For a second case, [slice the chart](2026-12-19-page-layout-and-output.md#check-editable-text-after-a-cut)
before removing its layer. Reopen the two bands and get `Trend` from
the copy. After removal both property dictionaries lack `OC0` and the
export has no plot. Each band still has a clipping path. Check which
paths paint before interpreting a nonzero `GetPaths()` count.

## Inspect a shared membership dictionary

Issue `10p` shipped in `fdd4de9c`. The [pruning fixture](../../../test/helpers/build-ocmd-prune-pdf.ts)
has two optional-content groups, A and B. Page properties `P1` and
`P2` point to indirect optional-content membership dictionaries.
Remove A, inspect the live dictionaries, then save and reopen.

First toggle A with B still on. Use `GetPaths()` for the visible
path and `GetPaths({ includeHidden: true })` for both blocks.

| A | Visible path | Count including hidden paths |
|---|---|---:|
| On | Red stroke at `[10, 10, 110, 110]` | 2 |
| Off | Blue fill at `[20, 20, 50, 50]` | 2 |
| Removed | None | 0 |

With A off, `/And` hides the first block and `/Not` reveals the second.
Removing A deletes both blocks. Reopen compressed saves with
`streamFilter` set to `ASCII85Decode` and `LZWDecode` in turn. In both
outputs `Default.ResolveVisibility` on the surviving `P1` reference
returns true even though neither block remains. This checks expression
evaluation (`3sn`) independently of membership cleanup (`10p`).

| Page property | Starting membership | Expected result |
|---|---|---|
| `P1` | `/OCGs [A B]` and `/VE [/And A B]` | Keep the mapping and dictionary. The member list and expression each reference only B. |
| `P2` | `/VE [/Not A]` | Drop the empty expression, the now-empty dictionary and its mapping. The old dictionary reference resolves to null before saving. |

The [round-trip tests](../../../test/ocg.test.ts) reacquire B after
opening the result. Compare surviving references with the reopened
layer's reference because the writer can renumber objects. Count both
the members and expression leaves. A visible page alone cannot tell
whether a stale reference has been left in the resource dictionary.

For a nested case, replace `P1`'s expression with `[/Or [/Not A] B]`
and map an extra property name to the same indirect dictionary as
`P2`. Remove A. Check both the live document and each full save
(`compressed: false` and `compressed: true`).

- Only `P1` remains. It has `/OCGs [B]` and `/VE [/Or B]`. Removing the
  last operand drops the nested `/Not` branch. The outer operator survives.
- Both names for the emptied dictionary disappear.
- `GetPaths({ includeHidden: true })` returns an empty array. Both
  original blocks referenced A, even though `P1` still has a member.

## Check properties outside the page cleanup

The following variations reproduced `okk9` on 25 December 2026. Save
and reopen each input before removing A to check an imported file.

1. In the [pruning fixture](../../../test/helpers/build-ocmd-prune-pdf.ts),
   replace the reference under `P1` with the dictionary itself. The
   marked block disappears, but the live dictionary still refers to A.
2. In the [nested Form fixture](../../../test/helpers/build-ocg-nested-xobject-pdf.ts),
   give `Fm0` its own `/Resources /Properties`. Map `L` directly to A
   and `P` to an indirect dictionary with the original `P1` membership.
   Prepend a drawing inside `/OC /P BDC … EMC` to the Form. Removing A
   processes the Form stream but leaves these resource entries behind.

After a full save both dictionaries contain `/OCGs [null B]` and
`/VE [/And null B]`. The Form also retains `/L null`. Check the
dictionary keys and the operands independently of the page's appearance.
The [nested XObject test](#check-a-nested-form) exercises a different
case where a Form's own `/OC` points straight to the deleted group.

## Evaluate an imported expression

Pass [`buildOcmdVePdf()`](../../../test/helpers/build-ocmd-ve-pdf.ts)
to [`checkMembership`](../../../README.md#check-a-visibility-expression)
for `3sn`. The first annotation, Form and `/MC0` all refer to a single
`/OCMD`. It has `/VE [/And A [/Not B]]` and no `/OCGs` key.

| A | B | Expression |
|---|---|---|
| On | Off | True |
| On | On | False |
| Off | Either | False |

With B on, [remove A](../../../README.md#remove-a-layer-and-its-content)
on a copy. The false visibility result still leaves a reference to A.
After saving and reopening, the page has no annotations and its
content is just `0 0 0 rg`. The `Fm0` resource remains without `/OC`.
The page's `MC0` property still points to a membership dictionary.
Its remaining expression is `[/And [/Not B]]`. Switching B off now
makes that expression true without restoring the removed content.

For precedence, use `/VE [/Not A]` together with `/P /AnyOn` and
`/OCGs [A]`. When A is on the expression returns false. Removing
`/VE` makes the policy return true.

For `h21v`, repeat with a fresh fixture, A on, and no `/VE`. Pass
the following dictionaries to `Default.ResolveVisibility`. Here A
denotes the original `layer.Ref` and `/P` defaults to `/AnyOn`.

| Dictionary | Result on `81f805b3` |
|---|---|
| `<< /Type /OCMD /OCGs [A] >>` | true |
| `<< /Type /OCMD /OCGs A >>` | false |

The [policy evaluator](../../../src/ocg.ts) sees an empty list in the
second case. With A off both return false, so start with A on. Repeat
the removal check separately because it accepts both spellings.

[Layer tests](../../../test/ocg.test.ts) check both decisions.
[Graph limits](../../../test/limits-graphs.test.ts) cover cycles and
deep expressions during extraction, rendering and removal.

## Membership and visibility

[Layer removal](../../../src/ocg.ts) tests membership in either `/OCGs`
or a nested `/VE`, regardless of current visibility. It removes matching
marked sections and annotations before pruning the membership dictionaries.
The cleanup walks indirect dictionaries referenced from page
`/Resources /Properties`. It removes empty subexpressions, keys left
without members and mappings pointing straight to the deleted group.
An unrelated dictionary that was already empty is left alone.

Visibility evaluation has a different rule. `LayerConfig.ResolveVisibility`
uses `/VE` when present and falls back to the `/P` policy over `/OCGs`
when absent. The public API can create layers and read existing expressions.
It has no builder for new membership expressions.

For a Form or image XObject, check its own binding and remaining
invocations. A direct binding to the deleted layer removes the object.
A matching membership-dictionary binding clears its `/OC`. Surviving
draws can still use the resource. Check [viewer actions](2026-12-19-interactive-actions-and-stamps.md#viewer-commands-and-visibility)
separately for retained operands and successor actions.
