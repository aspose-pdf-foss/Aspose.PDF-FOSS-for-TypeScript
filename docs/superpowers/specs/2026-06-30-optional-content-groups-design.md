# Optional Content Groups (Layers / OCG) — Design

> For current behavior after `q1g2`, [compare painting and extraction](../notes/2027-01-01-optional-content.md#compare-painting-and-extraction).
> The original scope below predates rendering and extraction support.

> For `ac0`, see [default and named visibility](../notes/2026-12-19-layer-removal.md#default-and-named-visibility)
> and the [preset example](../../../README.md#change-layer-visibility).
> A preset's base state also applies to groups added later.
> [Check a new layer after applying Print](../notes/2026-12-19-layer-removal.md#add-a-layer-after-applying-a-preset)
> with an explicit visibility override (`x40f`).

> `10p` added cleanup of indirect page membership dictionaries.
> `lzf` covers [direct page references](../notes/2026-12-19-layer-removal.md#check-a-direct-layer-reference).

Issue: `aspose-pdf-foss-for-ts-ac0` (P2, feature)
Date: 2026-06-30

## Goal

Read, enumerate, toggle, and remove optional-content layers via `/OCProperties`.
The original scope covered manipulation. The library exposes a live object-model API
to inspect layers, read/set their visibility in viewing configurations, edit named
configurations, and delete a layer together with its page-level marked content.
Everything round-trips through `Save()` (classic and `{ compressed: true }`).

## Background: the `/OCProperties` structure

`/OCProperties` lives in the document Catalog (`/Root`), so it is reachable by
Save's mark-sweep and is preserved automatically; any OCG made unreachable by a
delete is dropped on the next `Save()`.

```
/OCProperties <<
  /OCGs    [ ocg1 ocg2 ... ]    % array of all OCG dicts (must be indirect)
  /D       << ...config... >>   % the default viewing configuration
  /Configs [ << ...config... >> ... ]   % optional alternate named configs
>>
```

An OCG (layer) dict:

```
<< /Type /OCG /Name (Layer 1) /Intent /View /Usage << ... >> >>
```

A configuration dict (`/D` or an entry of `/Configs`):

```
<< /Name (text) /Creator (text)
   /BaseState /ON | /OFF    % default for groups not in /ON or /OFF (default /ON)
   /ON  [ ocgs ]            % groups forced ON
   /OFF [ ocgs ]            % groups forced OFF
   /Order [ ... ]           % display-tree order in the viewer UI
   /Locked [ ocgs ]
   /RBGroups [ ... ]        % radio-button (mutually exclusive) groups
>>
```

Content is associated with a layer either through marked content
(`/OC /MCx BDC ... EMC`, where `/MCx` maps via the page's `Resources /Properties`
to an OCG/OCMD dict, or an inline `/OC << ... >> BDC`) or through `/OC` on an
XObject or annotation dict.

## Architecture

A new module `src/ocg.ts` holding three live-handle classes over the
`/OCProperties` sub-tree, plus a `doc.OptionalContent` accessor on `document.ts`.

- Live-mutation model: handles wrap the resolved dicts from the objects map
  (mirroring `Field` in `form.ts`). Edits act directly on those dicts; `Save()`
  renumbers and rewrites the reachable graph.
- Content-stream excision reuses the existing `content.ts` tokenizer and the
  `pagecontent.ts` content helpers; no new low-level parsing.

## API surface

```ts
// Entry point. Returned by doc.OptionalContent (getter).
// Reflects an empty model when /OCProperties is absent; the dict is created
// lazily on the first mutating call (AddConfig / RemoveLayer-with-edits).
class OptionalContent {
  get Layers(): Layer[]                  // from /OCGs, in array order
  GetLayer(name: string): Layer | undefined   // first layer with that /Name
  RemoveLayer(layer: Layer): void        // delete + strip content (see below)

  get Default(): LayerConfig             // the /D configuration
  get Configs(): LayerConfig[]           // named /Configs entries
  GetConfig(name: string): LayerConfig | undefined
  AddConfig(name: string): LayerConfig   // append a new /Configs entry
  RemoveConfig(cfg: LayerConfig): void   // remove from /Configs (not /D)
}

// Live handle over one /OCG dict.
class Layer {
  get Name(): string;        set Name(v: string)
  get Intent(): string[]                 // /View, /Design (single name -> [name])
  get Visible(): boolean;    set Visible(v: boolean)   // sugar over Default
  readonly Ref: PdfRef                   // indirect ref (OCGs are indirect)
  readonly Dict: PdfDict
}

// Live handle over /D or a /Configs entry.
class LayerConfig {
  get Name(): string | undefined;    set Name(v: string)
  get Creator(): string | undefined
  get BaseState(): 'ON' | 'OFF';     set BaseState(v: 'ON' | 'OFF')
  IsVisible(layer: Layer): boolean
  SetVisible(layer: Layer, v: boolean): void
  get Locked(): Layer[]
  SetLocked(layer: Layer, v: boolean): void
}
```

### Visibility resolution

A layer is visible in a config when it is listed in the config's `/ON`, **or**
it is not listed in `/OFF` and `/BaseState` is `/ON` (the default). `SetVisible`
maintains the arrays explicitly: `SetVisible(true)` ensures the layer ref is in
`/ON` and removes it from `/OFF`; `SetVisible(false)` does the reverse. Layer
refs are compared by object/generation number. `Layer.Visible` delegates to
`Default.IsVisible / SetVisible`.

For membership dictionaries, [`ResolveVisibility`](2026-07-01-ocmd-ve-design.md)
evaluates `/VE` before considering the `/P` fallback. Pass the original
`/OC` value so explicit group overrides can still match (`3sn`).

## `RemoveLayer` semantics

The current [removal checks](../notes/2026-12-19-layer-removal.md) cover
page properties, shared dictionaries and nested content.

1. **Definition cleanup.** Remove the OCG ref from `/OCGs`; from `/D`'s
   `/ON /OFF /Order /Locked /RBGroups`; and from the same arrays in every
   `/Configs` entry. `/Order` may nest the ref inside arrays — remove it
   wherever it appears.
2. **Content.** Excise marked blocks belonging to the deleted group on
   pages and in referenced Forms. Check both direct references and
   [membership through `/OCGs` or `/VE`](2026-07-01-ocmd-ve-design.md).
3. **Annotations.** Remove annotations whose `/OC` matches.
4. **XObjects.** Follow indirect image and Form resources recursively.
   Record direct `/OC` bindings before rewriting any caller. A
   [nested Form](../notes/2026-12-19-layer-removal.md#check-a-nested-form)
   bound directly to the deleted group (`7kf`) loses its object,
   resource entries and every `Do`. Resolve a draw's name in the
   calling Form's resources. For objects drawn inside removed blocks,
   [check surviving invocations](../notes/2026-12-19-layer-removal.md#check-shared-xobjects)
   before deletion. Clear a matching membership dictionary binding
   on a surviving object. Each pass tracks visited object numbers.
   A [Form using page resources](../notes/2026-12-19-layer-removal.md#when-a-form-uses-page-resources)
   can keep an unresolved call or lose a shared drawing (`k8zv`).
5. **Page properties.** [Prune indirect membership dictionaries](../notes/2026-12-19-layer-removal.md#inspect-a-shared-membership-dictionary)
   first (`10p`). Keep other members. Drop entries pointing to newly
   empty dictionaries. Also [drop references straight to the deleted group](../notes/2026-12-19-layer-removal.md#check-a-direct-layer-reference)
   (`lzf`), even when there were no membership dictionaries. Delete the
   group object after cleaning up its references.

## Round-trip behaviour

Test full rewrites with `Save()` and `Save({ compressed: true })`.
A stale page property can point at an unrelated object after renumbering.
Reopen the output, check the deleted name is absent and resolve the
surviving names against the reopened layer list.

## Testing

New fixture `test/helpers/build-ocg-pdf.ts` building a document with:

- 2–3 OCGs in `/OCGs` with distinct `/Name`s.
- A `/D` config with mixed `/ON`/`/OFF` membership and an explicit `/BaseState`.
- One named `/Configs` entry with a different visibility state.
- Page content containing marked-content blocks (`/OC /MCx BDC … EMC`) bound to
  layers via `Resources /Properties`, including one nested pair.
- An annotation carrying `/OC` for a layer.
- An XObject carrying `/OC` for a layer.

Vitest (`test/ocg.test.ts`) covers:

- Enumerate layers: names and default visibility.
- Get/set `Layer.Visible` and per-config `IsVisible`/`SetVisible`, including the
  `BaseState`-default path.
- `LayerConfig` read/write: `AddConfig`, `RemoveConfig`, rename, per-layer state,
  `Locked`.
- `RemoveLayer` excises marked content, updates configurations and
  removes matching annotations. Check XObject invocations and the page
  property names separately.
- Full round-trip through `Save()` and `Save({ compressed: true })` — reload and
  re-assert the above.

README "Features" and "Limitations" sections updated to describe the optional-
content API and its boundaries.

## Follow-up work

[Layer authoring](2026-07-01-ocg-authoring-design.md) and
[visibility expressions](2026-07-01-ocmd-ve-design.md) shipped separately.
See [managing layers](../../../README.md#manage-optional-content-layers)
for current examples.
