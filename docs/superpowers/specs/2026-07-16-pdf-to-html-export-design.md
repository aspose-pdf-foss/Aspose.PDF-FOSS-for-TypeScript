# PDF → HTML export (`doc.ToHtml` / `page.ToHtml`)

> `6g6o` · Semantic HTML builds a [tagged table](../../../README.md#export-a-tagged-table-to-html)
> from its element. Its cells can supply the only page references.
> [Compare header associations](../notes/2026-12-19-semantic-figures-and-tables.md#check-html-header-associations)
> with the standalone table output. Both use the same PDF scope mapping
> and attribute escaping (`tqw`).
> [Compare the same page before and after tagging](../notes/2026-12-19-semantic-figures-and-tables.md#compare-a-schedule-with-an-illustration).
> The image source can stay identical while its description, position
> in the reading order and neighbouring cell roles change.

> **Current behaviour (`btqp`, `b96c`).** Tagged figures include each
> encodable image and describe the group once. [Check image order](../notes/2026-12-19-semantic-figures-and-tables.md#check-the-order-of-a-composite-figure)
> when the same figure owns direct images and child elements (`5stj`).
> An [untagged card border](../notes/2026-12-19-semantic-figures-and-tables.md#ruled-cards-and-tables)
> alone creates no table.

> **Current behaviour (kf8h).** Use semantic markup or choose a backdrop within fixed mode.
> [HTML options](../../../README.md#export-pdf-to-html) · [Verification](../notes/2026-12-18-html-export.md#check-the-backdrops)
> [Measure the text layer](../notes/2026-12-18-html-export.md#compare-ink-and-spans) separately from the
> [widget controls](../notes/2026-12-18-html-export.md#check-control-geometry-and-visibility).

Issue: `aspose-pdf-foss-for-ts-hdx`

## Goal

A third output alongside SVG and PNG: HTML. Two modes behind one option — a
reflowable `semantic` mode that yields meaningful markup, and a `fixed` mode
that reproduces page appearance with positioned text over a vector backdrop.
The export layer reuses the existing interpreter, extractors and table
model. It has no runtime dependencies.

## Public API

The original options below now form part of [`HtmlOptions`](../../../src/html.ts).
Fixed output also accepts `fonts`, `forms`, `backdrop` and `backdropScale`.
See [the public examples](../../../README.md#check-fixed-html-text-positions).

```ts
export interface HtmlOptions {
  /** Reflowable semantic markup or positioned pages. Default 'semantic'. */
  mode?: 'semantic' | 'fixed';
  /** Which page box defines the page size. Default 'crop'. `fixed` only. */
  box?: 'crop' | 'media';
  /** Composite annotation and form-field /AP appearances. Default true. */
  annotations?: boolean;
  /** Omit doctype/head/CSS and emit only the body markup. Default false. */
  fragment?: boolean;
  /** <title> text. Defaults to /Info /Title, else empty. */
  title?: string;
}

class Page     { ToHtml(options?: HtmlOptions): string }
class Document { ToHtml(options?: HtmlOptions): string }
```

Both return a **standalone HTML document** by default, mirroring the precedent
that `Page.ToSvg()` returns a standalone `<svg>`. `Page.ToHtml()` covers one
page; `Document.ToHtml()` covers all pages in one document. `fragment: true`
drops the shell and returns body markup only, for callers assembling their own
page.

`HtmlOptions` is exported from `index.ts` as a type.

### Relationship to the issue's original acceptance criteria

The issue reads *"tagged PDFs drive semantic structure …, untagged fall back to
positioned layout"*. That phrasing predates the mode split and is superseded:
mode is **explicit** and defaults to `semantic`. Tagged vs. untagged selects the
*source of structure* within semantic mode (StructTree vs. heuristics), not the
mode itself. `fixed` is what a caller asks for when they want positioned layout.
The bd acceptance criteria are updated to match.

## Modules

| File | Phase | Responsibility |
|---|---|---|
| `src/html.ts` | 1 | Entry points, document shell (doctype/head/CSS), escaping, mode dispatch |
| `src/docmodel.ts` | 1 | Build semantic nodes from the structure tree or inferred page layout |
| `src/htmlsemantic.ts` | 1 | Serialize semantic nodes, including table cells and their assets |
| `src/htmlfixed.ts` | 2 | `HtmlSink implements RenderSink` — SvgSink backdrop + positioned spans |
| `src/htmlfont.ts` | 2 | PDF font → CSS stack + weight + style; dedup into CSS classes |

Each is independently testable and depends only on existing exported models
(`TextRunInfo`, `TextBlock`, `Table`, `StructElement`).

`htmlfont.ts` maps fonts for fixed mode. Semantic mode can retain
[character emphasis](../notes/2026-12-18-extraction-fidelity.md#styles-and-content-streams)
while leaving font selection to the reader.

### Addition to `struct.ts`: `StructElement.Nodes`

The tagged walk must preserve the **interleaving** of an element's own text and
its child elements — a `Link` inside a `P` is ordinary. The existing public API
cannot express this: `Children` yields elements only and `ContentItems` yields
MCIDs only, so the order between them is lost and mixed-content text would be
dropped, failing the round-trip criterion. `struct.ts` already walks `/K` in
order privately via `kids()`; this exposes it in the form a renderer needs:

```ts
export interface StructTextNode { kind: 'text'; text: string; page: Page }
export type StructNode = StructElement | StructTextNode;

class StructElement {
  /** Direct kids in /K order: child elements and own text runs, interleaved.
   *  OBJR kids are skipped (no text contribution), matching GetText. */
  get Nodes(): StructNode[]
}
```

Each text node carries its own page, which is also what `Page.ToHtml`'s per-page
filtering keys on.

### Targeted lifts of existing private helpers

Two helpers are needed by a second consumer. Each is lifted to a shared home and
its original caller imports it back, so there is one implementation rather than
a copy:

- `deviceGray` → `src/colorspace.ts` (its natural home — it is a
  `ColorConverter`). It is **already** copy-pasted in `pagerender.ts` and
  `svgrender.ts`; the `imageHref` lift below would add a third copy. Consumers:
  `pagerender.ts`, `svgrender.ts`, `imagehref.ts`.
- `headingRanks` from `autotag.ts` → new `src/textrank.ts`, along with its
  `roundSize` and `dominantSize` collaborators. Ranks font sizes document-wide
  into body text vs. heading levels. Consumers: `autotag.ts`, `htmlsemantic.ts`.
- `imageHref` from `SvgSink` in `svgrender.ts` → new `src/imagehref.ts`.
  DCTDecode passthrough → `data:image/jpeg`; otherwise re-encode via `encodePng`
  / `pngDataUri`. Consumers: `SvgSink`, `htmlsemantic.ts`. This is a family of
  four coupled private methods — `imageHref`, `samplesToPng`,
  `isIndexedColorSpace`, `maskHref` — which all reach only for `this.doc`. They
  lift together as free functions taking `doc` as the first parameter; `SvgSink`
  keeps thin wrappers so its call sites are unchanged.

`SvgSink` itself is exported from `svgrender.ts` for `htmlfixed.ts` to wrap. It
is **not** re-exported from `index.ts` — it stays internal.

## Data flow — `fixed` mode

```
page → baseMatrix(box) → interpret(doc, page, sink, { annotations })
                              ↓
                         HtmlSink
                         ├─ save/restore/addClip/fill/stroke/image/shading → SvgSink (backdrop)
                         └─ glyphRun(info) → positioned <span>
```

For the default vector backdrop, one `interpret()` pass sends graphics
to `SvgSink` and ordinary text runs to `HtmlSink.glyphRun`. Modes 3
and 7 produce no span. A successful [PNG pass](../notes/2026-12-18-html-export.md#check-the-backdrops)
replaces the SVG. Only the full-page PNG uses transparent spans.

Per-page output:

```html
<div class="pg" style="width:612px;height:792px">
  <svg xmlns="http://www.w3.org/2000/svg" width="612" height="792" viewBox="0 0 612 792"></svg>
  <span class="f0" style="left:72px;top:121.696px;font-size:24px">Second</span>
  <span class="f0" style="left:72px;top:79.696px;font-size:24px">First</span>
</div>
```

The div is `position:relative` and sized to the selected box; the backdrop is
absolutely positioned at its origin; spans are absolutely positioned above it.
All lengths are CSS **px**, one per PDF unit — the `SvgSink` backdrop's viewBox
is unitless user-units rendered as px, so px is what keeps the text overlay
registered to the vector layer.

Span placement derives from `L = translate(0, rise) × tm × ctm` (the `ctm`
already folds in `baseMatrix`), whose translation part `(L[4], L[5])` is the
device-space baseline origin. `fontFamily`/`bold`/`italic`/`color` from
`TextRunInfo` resolve to a CSS class via `htmlfont.ts` (see below), and
`htmlfont` also supplies the **ascent ratio** used to convert the PDF baseline to
a CSS `top`:

- **Fast path** — axis-aligned, upright, uniform scale (`L[1]≈L[2]≈0`, `L[0]>0`,
  `L[3]<0`, `|L[0]|≈|L[3]|`): let `deviceSize = fontSize·|L[3]|`. Emit
  `left:L[4]; top:L[5] − ratio·deviceSize; font-size:deviceSize`. No transform —
  the clean case for the vast majority of runs.
- **General path** — rotation, skew, or non-uniform scale: emit
  `left:L[4]; top:L[5]; transform-origin:0 0;
  transform: matrix(L[0],L[1],−L[2],−L[3],0,0) translateY(−ratio·fontSize px);
  font-size:fontSize`. The inner `translateY` applies the baseline→top shift in
  the run's *local* space so it rotates with the text; the `−L[2]/−L[3]` sign
  flip is the same PDF-y-up → CSS-y-down flip `SvgSink.glyphRun` already uses. A
  rotated/skewed run is thus reproduced, never dropped.

Both paths use the family ascent estimate even for an embedded face.
The interpreter accounts for `Tz`, `Tc` and `Tw` in the next run's
origin. The horizontal span leaves its internal layout to the browser
(`wqde`). [Compare the two origins](../notes/2026-12-18-html-export.md#spacing-within-a-span).
Vertical runs use a separate span per mapped glyph.

Images and vectors need no HTML-side handling: the backdrop already inlines
images as data URIs through the same `imageHref` the SVG backend uses.

## Data flow — `semantic` mode

### Tagged (`GetStructTree()` non-null)

Walk the `StructElement` tree in `/K` (reading) order, mapping `StandardType` to
a tag:

| Structure type | HTML |
|---|---|
| `P` | `p` |
| `H1`–`H6` | `h1`–`h6` |
| `L` | `ul` |
| `LI` | `li` |
| `Lbl`, `LBody` | inline content of the `li` |
| `Table` | `tableFromStruct` on this element, then `Table.htmlWithAssets` |
| `Figure` | `img` with `Alt` as `alt` |
| `Link` | `a` for a recovered destination, otherwise just its contents |
| `Span` | `span` |
| `Document`, `Part`, `Sect`, `Div` | `div` |
| unmapped / custom role | `div` |

The HTML shell uses the document language. A paragraph's own `Lang`
sets its `lang` attribute. `ActualText` replaces the paragraph's contents,
including on each page where a shared paragraph appears. [Compare document
and page fragments](../notes/2026-12-18-html-export.md#compare-tagged-and-inferred-text)
for `hdx`.

The tagged document walk normally keeps a paragraph together across
pages. An inferred plot switches the shared model to per-page processing.
An untagged page containing only text can disappear if another page
has structure (`rro7`). Without a tree, pagination artifacts can enter
the heading ranks (`036z`).

`Page.ToHtml()` walks the same tree and keeps ancestors of content on
the requested page. For a table, [the document model](../../../src/docmodel.ts)
passes the current element to [`tableFromStruct`](../../../src/tablestruct.ts).
This preserves order even if an earlier element has no rows. Without
an explicit page filter, the first resolvable cell or the table itself
can identify the page. A cell map enables a descendant lookup as well.

Check [where the page is recorded](../notes/2026-12-19-semantic-figures-and-tables.md#check-where-the-page-is-recorded)
when only cell descendants own text (`g8b6`). For a table spanning pages,
the direct page call can include all rows. [Compare split bundle files](../notes/2026-12-19-semantic-figures-and-tables.md#compare-document-and-page-rows)
with the direct fragments (`hz7m`).

### Untagged

Per page: `GetStructuredText()` blocks + `GetTables()` + reachable images.

- `headingRanks` maps each block's dominant font size to `h1`–`h3`, else `p`.
- Blocks whose quad center falls inside a table's quad are dropped in favor of
  that table's `toHtml()` (the `centerInside` test autotag already uses).
- Images become `<img src="data:…">`.

Pages concatenate in page order.

## Error handling

When `imageHref` cannot encode an image, semantic mode skips the
unavailable source. A [tagged figure](../../../README.md#keep-figures-and-descriptions-together-in-html)
with no usable image can still emit an `img` with only an `alt` attribute.

A fixed page can retain the output already produced on a recoverable
rendering failure. Resource limits still propagate. Invalid option
combinations such as semantic output with `forms: true` throw `TypeError`.

## Testing

`test/html.test.ts`, with fixtures built programmatically by `test/helpers/`
builders in the existing style.

- **Untagged semantic**: blocks → `<p>`; a larger-size block → `<h1>`; a table →
  `<table>`; an image → `<img src="data:">`.
- **Tagged semantic**: `h1` / `p` / `ul`>`li` / `table` from the tree; `Alt` →
  `alt`; `ActualText` wins over glyph text; `lang` emitted.
- **Fixed**: span count and `left`/`top` match run positions; backdrop `<svg>`
  present; page div matches the crop box; a rotated run carries `transform`;
  text is not double-drawn.
- **Font mapping** (`htmlfont`): each generic family resolves to its stack,
  weight, style, and ascent ratio; identical `(family,weight,style,color)` tuples
  share one class.
- **Placement math**: fast-path `top`/`font-size` arithmetic against a known
  matrix (e.g. an upright run at a scale of 2 yields `deviceSize = 2·fontSize`
  and `top = L[5] − ratio·deviceSize`); a run with `L[1]≠0` takes the transform
  path.
- **Text coverage.** Compare prose with `GetText` on the plain fixtures.
  Check replacements against `ActualText` on tagged paragraphs.
- **Multi-page**: `Document.ToHtml({ mode: 'fixed' })` over 2 pages → 2
  `<div class="pg">` inside exactly one `<html>`.
- **Per-page tagged filtering.** On the two-page heading and paragraph
  fixture, `doc.Pages[1].ToHtml()` retains the paragraph's ancestors and
  omits the first page's heading. Check shared paragraphs and tables
  separately.
- **Shell**: `fragment: true` omits the doctype; `&`, `<`, `>`, `"` escape
  correctly.
- **Regression**: existing `autotag` tests stay green after the `headingRanks`
  lift.

`npm run typecheck` and `npm test` must both be green before the issue closes.

## Delivery

Two phases against issue `hdx`, each independently reviewable and each producing
working software.

**Phase 1 — semantic mode.** `html.ts`, `htmlsemantic.ts`, the
two helper lifts, `Page.ToHtml` / `Document.ToHtml`, tests, README. This alone
satisfies the acceptance criteria. Planned in
`docs/superpowers/plans/2026-07-16-pdf-to-html-semantic.md`.

**Phase 2 — fixed mode (`ec5`).** The [fixed export plan](../plans/2026-07-16-pdf-to-html-fixed.md)
added `htmlfixed.ts`, `htmlfont.ts` and the internal `SvgSink` export.
Both page and document calls accept `mode: 'fixed'`.

### `htmlfont.ts` — font mapping (Phase 2)

Input is the generic `fontFamily` (`serif`/`sans-serif`/`monospace`, already
derived in `pagerender.applyFontStyle`) plus `bold`/`italic` from `TextRunInfo`.
It emits a CSS font stack, weight, style, and — the piece unique to `fixed` mode
— a family-keyed **ascent ratio** for baseline placement:

| generic family | CSS stack | ascent ratio |
|---|---|---|
| `serif` | `"Times New Roman", Times, serif` | 0.836 |
| `sans-serif` | `Arial, Helvetica, sans-serif` | 0.846 |
| `monospace` | `"Courier New", Courier, monospace` | 0.756 |

`bold` → `font-weight:700`, `italic` → `font-style:italic`. Distinct
`(family, weight, style, color)` tuples dedup into CSS classes (`f0`, `f1`, …) in
the page `<style>`; `font-size` and position stay inline per span. The ascent
ratio keys on family only — the calibration below showed weight and style do not
change it.

### Resolved: text baseline placement

PDF positions text by its **baseline**; CSS positions a span by the **top of its
line box**, offset by the rendering font's ascent. `SvgSink.glyphRun` sidesteps
this because SVG `<text>` is baseline-anchored — HTML has no equivalent. With CSS
family mapping and no `@font-face`, the substitute font's ascent is not the PDF
font's, so no exact conversion exists; the placement is an approximation with a
tolerance that depends on the actual font and browser.

**Approach chosen:** `top = baseline − ascentRatio · size`, with `ascentRatio`
calibrated per font stack (table above). Calibration measured the DOM's own
baseline — a zero-size inline-block with `vertical-align:baseline` inside a
`line-height:1` box — so `ascentRatio = (baselineTop − boxTop) / fontSize` is
read exactly, with nothing eyeballed
(`_my/20260716/html-baseline-calibration.html`, throwaway harness).

**Measured (Chrome 150, Windows, dpr 1.25):** the ratio is size-independent —
the only variation (≤0.037em across 16/32/64/100 px) is device-pixel rounding —
and identical across regular/bold/italic. Generic `serif`≡Times New Roman
(0.836) and generic `sans-serif`≡Arial (0.846); generic `monospace` (0.824,
Consolas on this platform) differs from `Courier New` (0.756), so the export
names Courier New to match Std-14 PDFs faithfully and to pin a known ratio.

**Tolerance.** On the measured system the two monospace ratios differ by
0.068 em, about 1.09 px at 16 px. Other substitutions can give different
results. [WOFF embedding](2026-07-16-html-font-embedding-design.md)
shipped in `kkh`. See [the fixed export example](../../../README.md#embed-fonts-in-fixed-html)
for the font selection and asset options.

## Out of scope for the original design

- List reconstruction (`<ul>` / `<ol>`) from glyph positions in **untagged**
  semantic mode. Tagged lists are supported; untagged bullet detection is not.
- HTML → PDF (import). This is export only.
