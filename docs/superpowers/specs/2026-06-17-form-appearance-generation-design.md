# Form Appearance Generation — Design (Phase 2b)

> **Current behaviour (upwl.5).** Single-line fields, comb rows and combo displays accept vertical alignment during appearance generation and flattening.
> [README](../../../README.md#align-field-text-vertically) · [Verification](../notes/2026-12-18-form-template-editing.md#appearances-exports-and-saving)

**Date:** 2026-06-17
**Status:** Implemented. `5qz` expanded the two symbol-font width tables.
**Roadmap:** Phase 2b of the content-authoring roadmap
(`docs/superpowers/specs/2026-06-17-content-authoring-design.md`). Depends on the
Phase 1 drawing primitives and the existing `form.ts` field model.

## Problem

The original fill path set `/V` and delegated rendering to the viewer
through `/NeedAppearances`. A viewer that ignored the flag could show
a stale or empty field. Phase 2b added normal widget appearances
(`/AP /N`) for display, printing and flattening.

## Scope

In scope — generate appearances for:

- **Text fields** (`Tx`): single-line, multiline (word-wrap), and comb.
- **Checkbox / radio** (`Btn`): synthesize on/off appearances only when the
  widget has none; otherwise preserve author-supplied states.
- **Choice** (`Ch`): combo boxes (selected value) and list boxes (option list
  with highlighted selection).

Plus fidelity extras: `/MK` background + border painting, widget rotation
(`/MK /R`), `/DA` font/size/color/alignment, and Standard-14 font metrics.

Out of scope: pushbutton and signature fields (never display a value);
appearance generation for fields created from scratch (the library fills
existing forms); Type0/embedded-font width measurement (substituted — see
Limitations).

## Approach

A dedicated generator module plus a `/DA` parser, with `metrics.ts` extended
from Helvetica-only to the full Standard-14 width set. The field setters and a
new explicit API call into the generator. We reuse the low-level content
builders from `serialize.ts`/`pagecontent.ts` (`num`, `serializeString`,
`encodeWinAnsi`, the Standard-14 font-dict pattern) but **not** the page-targeted
`appendContent` — appearances are form XObjects, not page content.

Rejected alternatives: folding generation into `form.ts` (bloats a focused
255-line module); retargeting `PageGraphics` to emit into an XObject (refactors
shipped Phase-1 code for modest gain — appearance content is simple).

## Modules

| Module | Responsibility |
|--------|---------------|
| `src/metrics.ts` (extend) | Add the 14 AFM width tables (Helvetica×4, Times×4, Courier×4, Symbol, ZapfDingbats) keyed by base font; add `glyphWidth(font, code)` and `measure(font, bytes, size)`. Keep `measureWinAnsi(bytes, size)` as a Helvetica-bound shim so `stamp.ts` is untouched. |
| `src/da.ts` (new) | `parseDA(s) → { fontName, size, color }`; `resolveDA(doc, field, acroForm) → DA` with field→AcroForm→default fallback and DR→BaseFont→Standard-14 mapping. |
| `src/appearance.ts` (new) | `generateFieldAppearance(doc, acroForm, field)` — installs `/AP /N` on every widget of one field. Internal per-type layout helpers. |
| `src/form.ts` (wire) | Setters call the generator instead of setting `/NeedAppearances`; add `Form.GenerateAppearances()` and `Field.GenerateAppearance()`. |

## Public API

- `Form.GenerateAppearances(): void` — regenerate every terminal field, then
  delete `/NeedAppearances` from the AcroForm (document becomes
  viewer-independent).
- `Field.GenerateAppearance(): void` — regenerate just this field; leaves the
  global flag untouched.
- `Field.Value` setters now generate the field's appearance and **no longer set**
  `/NeedAppearances`.

No new exported types (`FieldType` is already public).

## Appearance generation algorithm

### Common envelope (every widget)

Build a form XObject stream and install it at `widget /AP /N`:

- `/Type /XObject`, `/Subtype /Form`, `/FormType 1`
- `/BBox [0 0 w h]` — `w,h` from the normalized absolute `/Rect`
- `/Matrix` — identity, or a BBox-preserving rotation from `/MK /R`
  (90/180/270)
- `/Resources << /Font << <key> <fontdict> >> >>` — register the DA font (reuse
  the `stamp.ts` Type1 font-dict pattern; copy from AcroForm `/DR /Font` when the
  named font lives there, else synthesize a Standard-14 Type1 dict). The
  resource key reuses the `/DA` font name when possible so the `/DA` string stays
  valid.
- content = MK painting + type-specific body, wrapped in `q … Q`

Buttons install a sub-dict `<< /<OnState> … /Off … >>`; text/choice install a
single stream.

### MK painting (all types, when `/MK` present)

- `/BG` array → fill the BBox (gray/RGB/CMYK by component count).
- `/BC` array → stroke an inset border at `/BS /W` width (default 1), honoring
  `/BS /S` (`S` solid, `D` dashed).
- For text and choices, `generateFieldAppearance` inserts `re W n` after
  painting the box (`xv8`). The text clip and body share the `/Tx` span.
  See [clip dimensions](../notes/2026-12-18-form-template-editing.md#text-and-choice-clipping)
  for underlines, bevels and widgets with no room inside the border.

### Text fields (`Tx`)

- **Single-line:** one line, vertically centered; horizontal placement by `/Q`
  (0 left, 1 center, 2 right) using `measure()`. Auto-size when DA size is 0:
  largest size that fits height (≈ `0.85·h`) and width.
- **Multiline** (`Ff` bit 13): greedy word-wrap by `measure()`, top-aligned,
  leading ≈ `1.15·size`; auto-size shrinks to fit all wrapped lines in the box.
- **Comb** (`Ff` bit 25, requires `/MaxLen`): `MaxLen` equal cells of width
  `w/MaxLen`, one glyph centered per cell.

### Checkbox / radio (`Btn`)

During normal generation, keep each widget's nonempty `/AP /N` state
dictionary intact. If it is absent or empty and the widget has usable
geometry, [`synthOnState`](../../../src/appearance.ts) selects a marked
state for that widget (`7ur`). Try the first applicable source.

1. Its `/AS` when that is a PDF name other than `/Off`.
2. The decoded nonempty PDF string at the widget's index in the
   field's `/Opt` array.
3. The current `/V` when it is a PDF name other than `/Off`.
4. `Yes`, matching the checkbox setter's fallback.

`buildButtonAP` installs that name and `Off`. Both streams paint
the widget background and border. Only the marked stream draws a
centered ZapfDingbats check (`4`) or radio circle (`l`). Generation
leaves `/V` and `/AS` alone. A setter can change both before generation.

The inference runs independently for each widget. A group value can
therefore give two radio widgets the same state (`twmp`). A literal
`Off` export can also give both streams the same key (`jgr9`). An
existing dictionary with only `Off` passes the nonempty check.

Creation can pass a known state directly. Keep the distinction between
a widget's existing state and its export string when reading `/Opt`.
See [the public example](../../../README.md#restore-missing-checkbox-and-radio-appearances)
and [precedence checks](../notes/2026-12-18-form-template-editing.md#missing-checkbox-and-radio-states).

### Choice (`Ch`)

- **Combo** (`Ff` bit 18): render the selected `/V` like a single-line
  left/`/Q` text field.
- **List:** draw each visible option line from `/Opt` starting at `/TI`; behind
  selected options (`/I` indices, else those matching `/V`) fill a highlight rect
  (`0.6 0.6 0.6 rg`); text left-aligned, clipped to the box.

## `/DA` parsing & metrics

### `parseDA` (`da.ts`)

Tokenize the default-appearance string (reuse `Lexer`) and scan operators,
keeping the last of each:

- `<name> <size> Tf` → font resource name + size (`0` = auto)
- `g` (gray), `rg` (RGB), `k` (CMYK→RGB) → fill color (default black)
- ignore everything else

Returns `{ fontName, size, color: [r,g,b] }`.

### `resolveDA(doc, field, acroForm)`

Field `/DA` if present, else AcroForm `/DA`, else default `"/Helv 0 Tf 0 g"`.
Map `fontName` to a base font: look it up in AcroForm `/DR /Font`, read its
`/BaseFont`; if that resolves to a Standard-14 name use it, otherwise substitute
Helvetica.

### Standard-14 metrics (`metrics.ts`)

[metrics.ts](../../../src/metrics.ts) stores 256 advances per face in
1,000-unit ems. The twelve Latin tables use WinAnsi. Symbol and
ZapfDingbats each use the face's own byte encoding. `Symb` and `ZaDb`
are the corresponding short names.

- `glyphWidth(font, code)` returns the advance in font units.
- `measure(font, bytes, size)` sums the advances, divides by 1,000 and
  multiplies by the point size. `measureWinAnsi` uses Helvetica.
- Both symbol-font tables contain nonzero entries at `0x20–0x7E`,
  `0xA1–0xEF` and `0xF1–0xFE`. Other entries are zero.

When checking saved appearance text, use an explicit PDF width if
present. For a byte outside a simple font's `/Widths` array, use
`/MissingWidth` if specified, otherwise an embedded advance or zero.
Without the array, a usable embedded advance takes precedence over
the AFM fallback. [Check both layout and extraction](../notes/2026-12-19-proof-sheets-and-text.md#symbol-and-zapfdingbats).
The byte that selects a check mark can still extract as `4` (`lh8y`).

For a synthesized button, `glyphBody` sets the font size to 80% of
the shorter local box dimension. Its horizontal origin is half the
box width left after subtracting the mark's advance. The checkbox
uses byte `0x34` (846 units) and the radio uses `0x6C` (791 units).
See [a 20 pt example](../notes/2026-12-19-proof-sheets-and-text.md#symbol-and-zapfdingbats).

## `/NeedAppearances` lifecycle

- A `Field.Value` setter generates that field's appearance and does **not** set
  `/NeedAppearances`, nor clear an existing global flag (other untouched fields
  may still rely on it).
- `Form.GenerateAppearances()` regenerates **all** fields, then **deletes**
  `/NeedAppearances`.
- `Field.GenerateAppearance()` regenerates one field; leaves the global flag
  as-is.
- Writing or removing `TextField.RichTextValue` leaves the existing
  widget drawing in place. [Regenerate after editing markup](2026-08-04-text-field-variants-design.md#rv)
  before saving an interactive form (`a2l8`).

## Error handling & edge cases

- **Missing/degenerate `/Rect`** (absent or zero-area) → skip that widget, no
  throw. Generation is best-effort per widget.
- **Unencodable characters** → dropped, consistent with `encodeWinAnsi` in
  `stamp.ts`.
- **Auto-size floor:** below a minimum size (≈4pt) stop shrinking and clip to the
  box (no infinite shrink).
- **No widgets / pushbutton / signature** → no-op.
- **Existing `/AP`:** replaced for text/choice on regeneration (we own it);
  preserved for checkbox/radio unless absent.
- **Live-mutation invariant:** mutate live widget dicts and allocate new XObject
  stream objects via `doc.allocObject`; never touch `Save`’s renumbering.
  Generated streams are uncompressed `raw` bytes; `Save({ compressed })`
  flate-compresses them like any stream.

## Limitations (v1)

- Type0/embedded DA fonts can't be measured: layout uses Helvetica metrics as an
  approximation while drawing with the named font.
- [Symbol and ZapfDingbats metrics](../../../README.md#check-symbol-and-zapfdingbats-advances) support appearance layout. Named text authoring is limited to the Latin faces.
- [New checkboxes and radio groups](../../../README.md#create-checkboxes-and-radio-groups) now receive on and off appearances at creation.

## Testing strategy

Fixtures: extend `test/helpers/build-form-pdf.ts` (or add
`build-appearance-pdf.ts`) to emit widgets with `/Rect`, `/DA`, `/MK`, `/Q`,
flags, and `/Opt`/`/TI`/`/I`, matching existing builder style.

Unit tests:

- `da.test.ts` — `parseDA` across `Tf`/`g`/`rg`/`k`, missing/malformed strings;
  `resolveDA` fallback chain and DR→BaseFont→Standard-14 mapping.
- `metrics.test.ts` — spot-checked AFM widths per family (e.g. Helvetica
  space=278, Courier fixed=600), `measure` additivity, name normalization.
- `appearance.test.ts` — the core: for each field type, generate then assert the
  `/AP /N` is a `/Form` XObject with correct `/BBox`/`/Resources`; tokenize its
  content with `parseContentStream` and assert structure — `BT/Tf/Td/Tj/ET`
  present, correct font key & size, alignment offset within tolerance, multiline
  → N `Tj`s, comb → `MaxLen` placements, choice highlight emits `re … f` behind
  selected rows, MK emits fill/border ops.

Integration tests:

- Setter path: set a value → `/AP /N` exists and `/NeedAppearances` was not
  added.
- `Form.GenerateAppearances()` → all fields have `/AP`, global
  `/NeedAppearances` deleted.
- Round-trip: `Open → set → Save → Open` re-reads `/AP` and `/V` (also under
  `Save({ compressed })`).

Gates: `npm run typecheck` and full `npm test` green before close; the existing
suite stays untouched (the `measureWinAnsi` shim keeps `stamp.ts` tests stable).
