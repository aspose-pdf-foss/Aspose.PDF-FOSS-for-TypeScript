# OCG Authoring (hz2) — Design

> For `q1g2`, [compare usage events with named presets](../notes/2027-01-01-optional-content.md#compare-an-event-with-a-preset)
> before [flattening the selected view](../../../README.md#flatten-the-default-view).

> [Adding a layer after applying a preset](../notes/2026-12-19-layer-removal.md#add-a-layer-after-applying-a-preset)
> checks the assumption below that the default base state is ON.
> With OFF, set `layer.Visible = true` explicitly after creation (`x40f`).

> `10p` added cleanup of indirect page membership dictionaries after layer deletion.
> See the [membership and removal checks](../notes/2026-12-19-layer-removal.md).

Issue: `aspose-pdf-foss-for-ts-hz2` — *OCG: create new layers and author layered content*.
Counterpart to `ac0` (read/edit/delete OCGs). This adds **creation** of brand-new
optional-content groups and **tagging** of newly-authored content into a layer.

## Goal

Let callers create optional-content groups and attach content to them:

1. Create OCGs (`OptionalContent.AddLayer`), including nesting in the viewer's
   layer panel (`/D /Order`).
2. Tag authored vector content into a layer (`PageGraphics.BeginLayer`/`EndLayer`
   emitting `/OC /OCn BDC … EMC`).
3. Tag whole images and annotations into a layer (`/OC` on the object).

All of it round-trips through `Save()` and re-enumerates via the existing
`ac0` read API.

## Starting point before authoring

- `src/ocg.ts` — `OptionalContent` / `Layer` / `LayerConfig`. Read/edit/delete
  only. Has `ensureOcProps()` (creates `/OCProperties` with empty `/OCGs` and
  `/D { /Order [] }`), `Default` (the `/D` config), `layerForRef`, `sameRef`,
  `arrayOf`, `resolveDict`, `AddConfig` (the model for allocating + appending).
- `src/graphics.ts` — `PageGraphics`, a buffered op builder. `BeginMarkedContent`
  emits `<</MCID n>> BDC` (structure tagging, not OC). `setOpacity` shows the
  eager-resource-registration pattern (`registerExtGState`).
- `src/pagecontent.ts` — `ensureOwnResources`, `ensureOwnSubdict`, `freshKey`,
  `registerExtGState` (search-existing-then-fresh-key registration model).
- `src/imageembed.ts` — `addImage` / `AddImageOptions`. Builds an image XObject
  and sets its dict keys; already supports an `opts.tag` structure element.
- `src/annotation.ts` — base `Annotation` with `readonly Dict` and `touch()`;
  every setter calls `touch()` (`markModified`).
- `RemoveLayer` cleans up matching annotations, Form and image bindings
  and page properties. See [the removal checks](../notes/2026-12-19-layer-removal.md).

`allocObject(obj): PdfRef` — allocates and returns a ref.

## 1. Create layers — `OptionalContent.AddLayer`

```ts
export interface AddLayerOptions {
  /** Nest the new layer under this one in /D /Order. Default: top level. */
  parent?: Layer;
  /** False adds an explicit OFF entry. Otherwise inherit the base state. */
  visible?: boolean;
  /** /Intent name(s). Default: 'View'. */
  intent?: string | string[];
}

AddLayer(name: string, opts?: AddLayerOptions): Layer
```

Behaviour:

1. `ensureOcProps()`.
2. Build the OCG dict: `<< /Type /OCG /Name (name) >>`, plus `/Intent` when
   `opts.intent` is given (a name for a single string, an array of names for an
   array).
3. `const ref = doc.allocObject(dict)`; append `ref` to `/OCGs`.
4. Wire `/D /Order` (via `Default.Dict`, key `Order`, create `[]` if absent):
   - **no parent** — append `ref` at the top level of `/Order`.
   - **parent** — recursively locate `parent.Ref` in direct `/Order` arrays.
     If the element immediately after it is an array, push `ref` into that array;
     otherwise insert a fresh `[ref]` array immediately after `parent.Ref`. This
     is PDF's "OCG ref followed by a children array" group form (§8.11.4.3), so a
     parent layer doubles as its own group heading. If `parent.Ref` is not found
     in `/Order`, fall back to appending at top level.
5. `visible === false` → `this.Default.SetVisible(layer, false)` (adds to
   `/D /OFF`). True and omitted values inherit the base state (`x40f`).
6. For a document version below 1.5, set the catalog version to 1.5.
   Mark the document modified and return the new `Layer`.

Order editing copies direct arrays. A branch behind an indirect array
can be missed (`pn6k`). Use a parent from the same document (`uzhf`).
The [two-rectangle example](../../../README.md#check-nested-layers-after-saving)
checks each child's visibility independently of the panel parent.

## 2. Tag authored content — `PageGraphics.BeginLayer` / `EndLayer`

```ts
BeginLayer(layer: Layer): this   // -> `/OC /OCn BDC`
EndLayer(): this                 // -> `EMC`
```

- `BeginLayer` eagerly registers `layer.Ref` in the page's
  `/Resources /Properties` and buffers `/OC /<key> BDC`.
- `EndLayer` buffers `EMC`.
- Balancing BDC/EMC is the caller's responsibility, matching the existing
  `BeginMarkedContent`/`EndMarkedContent`.

`VectorGraphics.BeginLayer` calls [`registerOcPropertyIn`](../../../src/pagecontent.ts)
with the builder's resources. The helper reuses a key matching the
object and generation numbers or allocates a fresh `OC` key. Page
graphics append the buffered operations on `apply()`. [Check both
the property names and saved pixels](../notes/2026-12-19-layer-removal.md#check-authored-layers).

When deleting the layer, `pruneProperties` checks the stored reference
directly (`lzf`). The property name can be arbitrary in an imported PDF.
Remove [unused aliases](../notes/2026-12-19-layer-removal.md#check-unused-names-on-another-page)
on every page. The same key on a different page can identify a surviving
layer, so resolve names within each resource dictionary.

## 3. Tag images & annotations

**Image** — `AddImageOptions` gains:

```ts
/** Attach the image XObject to an optional-content layer (sets /OC). */
layer?: Layer;
```

When set, `addImage` sets `/OC = layer.Ref` on the built image XObject dict
(`built.stream.dict`) before `allocObject`. Whole-XObject membership — no BDC
needed; composes with `RemoveLayer`'s existing XObject `/OC` handling.

**Annotation** — base `Annotation` gains a `Layer` accessor:

```ts
get Layer(): Layer | undefined       // resolve /OC via doc.OptionalContent.layerForRef
set Layer(v: Layer | undefined)      // set /OC = v.Ref, or delete /OC; touch()
```

## 4. Public exports

`AddLayerOptions` exported from `index.ts` (alongside the existing `OptionalContent`,
`Layer`, `LayerConfig`). `Layer` accessor and `PageGraphics.BeginLayer/EndLayer`
need no new exports (the classes are already exported).

## 5. Tests & docs

New/extended vitest (mirroring the ac0 OCG tests and a fixture builder in
`test/helpers/`):

- `AddLayer` top-level: appears in `/OCGs` and `/D /Order`, `Visible` true.
- `AddLayer` nested (`parent`): `/Order` shape is `[ parent [ child … ] ]`.
- `AddLayer` with `visible: false`: layer ref in `/D /OFF`, `Visible` false.
- `AddLayer` with `intent`: `/Intent` name / name-array.
- `PageGraphics.BeginLayer`/`EndLayer`: content contains `/OC /OCn BDC … EMC`
  and `/Resources /Properties /OCn` resolves to the OCG.
- Image `layer`: image XObject dict has `/OC` → the OCG.
- Annotation `Layer` get/set: sets and clears `/OC`.
- Reopen the result. Inspect the flat `OptionalContent.Layers` list for
  names and visibility. Read `Default.Dict.get('Order')` for nesting.

README "Layers" section: add an authoring example (create a layer, draw into it
via `BeginLayer`/`EndLayer`, tag an image/annotation).

## Non-goals

- Label-only (string) group headings in `/Order` — parent layers act as headings.
- Authoring OCMD visibility expressions. `3sn` [evaluates imported expressions](2026-07-01-ocmd-ve-design.md) and checks membership during removal.
- Auto-balancing of BDC/EMC — caller-managed, like the structure API.
- Removing [a block inside a shared Form](../notes/2026-12-19-layer-removal.md#remove-a-marked-block-from-a-shared-form)
  (`gvu`) resolves names locally and changes all draws of the Form.
  The page's `Do` calls survive this edit.
- XObject removal shipped separately (`647`, `7kf`). An image or
  [nested Form](../notes/2026-12-19-layer-removal.md#check-a-nested-form)
  directly bound to the deleted group loses each draw resolved through
  the caller’s own resources. [Page resource fallback](../notes/2026-12-19-layer-removal.md#when-a-form-uses-page-resources)
  can leave a call unresolved (`k8zv`). If the binding
  is on a marked block, check for surviving draws before deleting the
  resource. [Compare the three Forms](../notes/2026-12-19-layer-removal.md#check-shared-xobjects).
  A surviving draw on another page keeps the Form alive. A surviving
  annotation's `/AP /N` alone can lose the Form (`76s1`). Check both
  cases after a full save. [Check layer ownership](../notes/2026-12-19-layer-removal.md#check-layer-ownership)
  before assigning a parent, drawing into a group, attaching a barcode
  or removing a group. Object numbers can
  coincide between documents.
