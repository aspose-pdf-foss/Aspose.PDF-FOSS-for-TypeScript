# Barcode generation (1D Code128/EAN + 2D QR) — design

> **Generation (`66f`, `81g`).** Code 128 accepts all ASCII characters,
> including controls. A placement's `layer` covers only the bars or matrix.
> [Compare the vector and raster results](../notes/2026-12-18-authoring.md#barcode-symbols-and-labels).

> **Page placement (`zdae`).** [`Page.AddBarcode`](../../../README.md#generate-barcodes-and-qr-codes)
> applies `tag`, `alt` or `artifact` to the symbol and built-in label together.
> [Check both render modes after saving](../notes/2026-12-18-authoring.md#barcode-symbols-and-labels).
>
> **Current behaviour (1ygw.5).** Basic Code 39 is available for page placement. Dynamic XFA barcodes use the edit region and rely on the template for surrounding whitespace.
> Compare [printed labels](../../../README.md#render-linear-xfa-barcodes) with the
> [decoded payloads](../../../test/fixtures/barcode-zxing/PROVENANCE.md#xfa-labels-and-scanlines) for automatic check digits and Code 39 case changes.

Issue: `aspose-pdf-foss-for-ts-66f` (P3, feature)

## Goal

Pure-TS, zero-dependency barcode **generators** that emit either vector graphics
or an image XObject placeable on a page. Symbologies: Code128, EAN-13 (plus its
table-sharing cousins UPC-A and EAN-8), and QR. Recognition/decoding is out of
scope.

## Architecture

Pure generators feeding a placement layer, mirroring how `imageembed.ts` (build)
feeds `Page.AddImage` (place).

- **`src/barcode.ts`** — public 1D generators and the shared **module model**.
  Zero PDF knowledge: payload in → module geometry out.
- **`src/qr.ts`** — the QR encoder (segment encoding, Reed–Solomon ECC over
  GF(256), matrix layout + function patterns, data masking with penalty-based
  mask selection). Kept separate because it is the largest, most self-contained
  piece. Exports `makeQr`, re-exported through `barcode.ts`.
- **`src/barcodeplace.ts`** — turns a `BarcodeModel` into page content (vector
  rectangles or a 1-bit `/ImageMask` stencil) plus optional human-readable text.
- **`Page.AddBarcode`** in `src/page.ts` — a thin wrapper over `barcodeplace.ts`,
  consistent with the existing `Page.Add*` surface (`AddImage`, `AddText`).

### Module model (the interface between the two halves)

```ts
/** 1D: a row of alternating bar/space runs measured in unit modules.
 *  modules[0] is a bar; runs alternate bar, space, bar, ... */
interface LinearBarcode {
  kind: 'linear';
  modules: number[];   // run widths in unit modules
  quietLeft: number;   // modules before the first bar
  quietRight: number;  // modules after the last bar
  text?: string;       // payload for the optional caption
}

/** Row-major module grid. QR uses size for both dimensions. */
interface MatrixBarcode {
  kind: 'matrix';
  size: number;
  dark: boolean[];
  width?: number;      // columns, defaults to size
  height?: number;     // rows, defaults to size
  rowHeight?: number;  // module widths per row, defaults to 1
  quiet?: number;      // modules on each edge, defaults to 4
}

type BarcodeModel = LinearBarcode | MatrixBarcode;
```

### Generators (all exported for low-level use)

- `makeCode128(data: string): LinearBarcode` — full Code128 with automatic code
  set selection (A/B/C). Use C for digit pairs, switch or shift between
  A and B as needed, and include start, modulo-103 check and stop symbols.
  Accept ASCII 0–127.
- `makeEan13(digits: string): LinearBarcode` — 12 or 13 digits; the 13th (check)
  digit is validated if supplied, computed if omitted.
- `makeUpcA(digits: string): LinearBarcode` — 11 or 12 digits (shares EAN tables).
- `makeEan8(digits: string): LinearBarcode` — 7 or 8 digits.
- `makeQr(data: string, opts?: { ecc?: 'L'|'M'|'Q'|'H'; version?: number }):
  MatrixBarcode` — automatic mode selection (numeric / alphanumeric / byte-UTF-8),
  all four ECC levels, automatic version sizing 1..40 (overridable via `version`),
  penalty-based mask selection.
- `makePdf417(data: string, opts?: Pdf417Options): MatrixBarcode` uses
  1–30 data columns and error correction levels 0–8. Reserve two quiet
  modules per edge and three module widths per row.
- `makeDataMatrix(data: string, opts?: DataMatrixOptions): MatrixBarcode`
  uses square ECC 200 symbols by default. Allow a rectangle with
  `shape: 'any'` or require one with `shape: 'rectangle'`. Reserve
  one quiet module per edge. For both `2srz.3` encoders, empty strings
  raise `TypeError` and excess capacity raises `RangeError`.

Invalid input (non-digit EAN payload, wrong length, checksum mismatch,
data too large for the chosen version/ECC) throws `TypeError` or `PdfParseError`.

### Code 128 character sets

[The automatic encoder](../../../src/barcode.ts) accepts nonempty ASCII
strings (`81g`). Empty input raises `TypeError`. A value above `0x7F`
raises `PdfParseError`. Group separator (`\x1D`) is a data character.
No special escape requests FNC1.

| Set | Start | Input and symbol value |
|---|---|---|
| A | 103 | `0x00–0x1F` add 64. `0x20–0x5F` subtract 32. |
| B | 104 | `0x20–0x7F` subtract 32. |
| C | 105 | A pair of digits gives a value from 0 to 99. |

Start in C for four leading digits or an entirely numeric even-length
payload. Otherwise the first character exclusive to A or B chooses
the start set, defaulting to B. In A or B, four upcoming digits or
two final digits trigger C. C consumes a pair under the same test.
On leaving C, scan for the next exclusive character to select A or B.
For example, `'1234\t'` starts in C for `12` and switches to A for
`3`, `4` and the tab. This costs one extra symbol (`rlz5`). Measure
the actual runs when calculating the space needed for a mixed payload.

A single character requiring the opposite set uses SHIFT (98).
Two consecutive characters exclusive to the other set cause a switch.
The selector is greedy. Include switches and shifts in the weighted
modulo-103 checksum. Append Stop (106) and report ten quiet modules
per side separately. See [the control-character example](../../../README.md#encode-control-characters-in-code-128)
and [symbol checks](../notes/2026-12-18-authoring.md#barcode-symbols-and-labels).

## Public placement API

```ts
// Page.AddBarcode(spec, [x, y, width, height], opts?) returns void.

type BarcodeSpec =
  | { type: 'code128' | 'code39'; data: string }
  | { type: 'ean13' | 'upca' | 'ean8'; data: string }
  | { type: 'qr'; data: string; ecc?: QrEcc; version?: number }
  | ({ type: 'pdf417'; data: string } & Pdf417Options)
  | ({ type: 'datamatrix'; data: string } & DataMatrixOptions);

interface AddBarcodeOptions {
  render?: 'vector' | 'raster';   // default 'vector'
  color?: [number, number, number];  // dark-module RGB 0..1, default [0,0,0]
  quietZone?: boolean;            // include spec-required margins, default true
  text?: boolean;                 // on for EAN/UPC, off for Code 128/39, ignored for 2D
  layer?: Layer;                  // symbol only, excludes the built-in label
  tag?: StructElement;            // existing element for the symbol and label
  alt?: string;                   // create a Figure if a tree exists and tag is absent
  artifact?: boolean;             // true excludes tag and alt
}
```

For a linear barcode, divide the available width by the sum of the run
widths plus the enabled quiet zones. A caption reserves the smaller of
12 pt and 20% of the height below the bars. For a QR code, divide the
shorter dimension by `size + 8` with quiet zones enabled. Both modes
centre the resulting square. [Compare module counts and pixels](../notes/2026-12-18-authoring.md#measure-barcode-modules).

For [PDF417 and Data Matrix](../notes/2026-12-30-form-data-and-barcodes.md#measure-the-printed-matrix)
fit the two dimensions independently and use the smaller scale.
`barcodemodel.ts` also supplies this layout to paper barcode appearances.
Use a fully populated rectangle (`9r9s`) and a layer owned by the page's
document (`2io5`).

## Rendering

- **Vector (default).** Emit filled rectangles directly into the content
  stream, one per bar or dark matrix module, and paint them with a single `f`. With
  a layer, wrap these operations in an optional-content block.
- **Raster.** Build a 1-bit `/ImageMask` stencil XObject (one bit per module,
  MSB-first rows padded to byte boundaries) and paint it in `color`, scaled to
  `rect` with a `cm`. Idiomatic and tiny for barcodes; reuses the XObject and
  own-resources registration used by `imageembed.ts`. No PNG/JPEG encoder needed.

## Human-readable text (HRI)

The label uses Standard-14 Helvetica in both render modes. The renderer
centres it when it fits and starts at the left edge otherwise. EAN and
UPC labels include the check digit.

For marked content, `stampText` supplies the text operators before
`markDrawing` wraps the bars and label together. Unmarked placements
retain a separate `Page.AddText` call. For a caption with its own
structure element, pass `text: false` and draw it separately.

## Testing (`test/barcode.test.ts`)

1. **Code 128** — [round-trip tests](../../../test/barcode.test.ts)
   include alphanumerics, digit runs, controls among lowercase letters
   and all 128 ASCII characters. [`decode128`](../../../test/helpers/decode-barcode.ts)
   reads exact run widths from the shared pattern table. It checks the
   payload only. Test the checksum and rendered bars separately.
2. **Other symbols** — verify the EAN and UPC check digits and compare
   QR codewords and the decoded matrix with the input.
3. **Placement smoke tests** — `AddBarcode` in both `vector` and `raster` mode
   yields a saveable PDF whose page content (or `/XObject` `/ImageMask`) contains
   the expected operators; invalid payloads throw `TypeError` / `PdfParseError`.

Fixtures are built programmatically in `test/helpers/`, matching existing style.

## Docs

See [placement and model generators](../../../README.md#generate-barcodes-and-qr-codes)
and [Code 128 controls](../../../README.md#encode-control-characters-in-code-128).

## Original non-goals

- Barcode **recognition / decoding** (deferred to a larger image-processing
  effort).
- The original scope excluded other symbologies. [Page placement](../../../README.md#generate-barcodes-and-qr-codes)
  has since added Code 39, PDF417 and Data Matrix.
- Micro-QR and structured-append QR.
