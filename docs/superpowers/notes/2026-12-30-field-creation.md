# Verify field creation and styling

For `dbpr`, start with the [two-page order form](../../../README.md#build-a-two-page-order-form).
Keep the bytes returned by `makeDispatchForm()` so each edit starts
from the same six fields. Run the [creation](../../../test/form-create.test.ts)
and [style](../../../test/form-style.test.ts) tests alongside these checks.
Use the same saved bytes to [compare the inventory and answer schema](2026-12-31-form-contracts.md#compare-the-order-form-before-and-after-filling).

```sh
npm test -- test/form-create.test.ts test/form-style.test.ts test/readme-api.test.ts
```

## Inspect the saved order form

```ts
import { ButtonField, Document } from '@asposefoss/pdf';

export function inspectOrder(bytes: Uint8Array) {
  const doc = Document.Open(bytes);
  try {
    const form = doc.Form;
    return form.Fields.map(field => ({
      name: field.FullName,
      type: field.Type,
      value: field.Value,
      widgets: field.Widgets.length,
      action: field instanceof ButtonField ? field.Action?.type : undefined,
    }));
  } finally {
    doc.Close();
  }
}
```

The [field tree](../../../src/formcreate.ts) has two root entries,
`order` and `reset`. Only terminal fields appear in the result. Page
one has five widget annotations and page two has two. Check each
widget's page reference against the page that lists it. The new form
has default font resources and no `/NeedAppearances` flag.

| Field | Stored answer | What to check in addition |
|---|---|---|
| `order.code` (`dbpr.1`, `dbpr.2`) | `'AB1234'` | The partial name is `code`. `Required` and `Comb` are true. `MaxLen` is 6. Check the six cells and dashed border. |
| `order.packed` (`dbpr.3`) | `true` | `Options` contains `Packed`. Widget `/AS` selects that appearance. Assign false to select `Off`. |
| `order.method` (`dbpr.3`) | `'delivery'` | One field owns two widgets. Their states in option order are `Off` and `delivery`. Assign `'Off'` to clear both, then `'pickup'` to select the first. |
| `order.city` (`dbpr.4`) | `'YRK'` | Flatten this field on a copy. The first page gains “York” in extracted text. The original widget stored index 0. |
| `order.docs` (`dbpr.4`) | `['Invoice', 'Manifest']` | Initial indices are `[0, 2]`. All three labels extract after flattening. Check highlighting separately. |
| `reset` (`dbpr.5`) | No `/V` | The activation action is `reset`. Check normal, rollover and down appearances (`/N`, `/R`, `/D`). Reading the action leaves the answers intact. |

Repeat list creation with `value: ['Invoice']`. The initial `Value`
is the string `'Invoice'` and `/I` is `[0]`. Assigning the array through
`Value` instead removes `/I` and preserves the array after a save.
[Editing the available options](2026-12-18-form-template-editing.md#editing-choice-options)
is a separate operation.

For a button with an icon, run [the reset button example](../../../README.md#position-a-push-button-icon)
with the [BMP](../../../test/fixtures/bmp/gdi-24bpp.bmp) and
[TIFF](../../../test/fixtures/tiff/libtiff-deflate-pred.tif). Both
produced a 20 × 12 icon form and three states. Flattening the button
painted one widget and preserved “Reset” in page text. Check the
[rotated layouts](2026-12-18-form-template-editing.md#push-button-layouts)
before changing the caption.

## Compare creation paths

On a fresh Letter document, retain `const held = doc.Form` before
creating `client.city` with `init` set to
`{ name: 'client.city', rect: [72, 700, 272, 724] }`. Repeat on a fresh
document for each row. Read `Fields` and `Get` again from the held form.

| Creation call | `held.Fields.length` | Fresh `doc.Form.Fields.length` |
|---|---:|---:|
| `doc.Form.AddTextField({ ...init, page: 1 })` | 1 | 1 |
| `doc.Pages[0].AddTextField(init)` | 0 | 1 |

On the second path `held.Get('client.city')` returns `undefined`.
A fresh lookup and the saved file both contain the field. The
[page method](../../../src/page.ts) calls the builder directly and
skips the revision change in [Form](../../../src/form.ts) (`c77e`).

For a [signature field](2026-12-31-prepared-signature-fields.md#check-the-unsigned-field),
compare the fresh form, the saved page widget and `Signatures`.
Fill the field by passing its full name to `Sign` or `Certify`.

## Check a rejected name

Use a one-page A4 input with
`LoadLimits.defaults.with({ maxNestingDepth: 6 })` passed as
`OpenOptions.limits`. On separate copies, create a text field named
`a.b.c.d.e.f.g` with the same rectangle and `value: 'York'`.

- `doc.Form.AddTextField` throws `ResourceLimitError` on level seven
  while rebuilding its list. The insertion has already happened.
- `page.AddTextField` returns the field. The next `doc.Form` access
  hits the same limit.
- In both cases a save reopened with default limits contains the new
  field (`6900`). Discard the failed edit and return to the original
  bytes before retrying. Compare with the [invalid path tests](../../../test/form-create.test.ts)
  for an empty name component or a duplicate terminal.

## Compare border updates

For `dbpr.6`, use [the email field](../../../README.md#field-styling).
Start each edit with the same blue 3 pt dashed border. Inspect the
saved `/BS` dictionary and the stroke in the normal appearance.

| Update | Width and style | Appearance operators |
|---|---|---|
| Only `textColor: [1, 0, 0]` | 3, dashed | `0 0 1 RG 3 w [4 2] 0 d` |
| Only `borderColor: [1, 0, 0]` | 1, solid | `1 0 0 RG 1 w` |
| Red border with width 3, dashed style and pattern repeated | 3, dashed | `1 0 0 RG 3 w [4 2] 0 d` |

The colour-only border edit leaves `/D [4 2]` in the dictionary but
sets `/S /S`, so the stroke is solid (`wvx8`). [The style writer](../../../src/fieldstyle.ts)
supplies both width and style defaults whenever it updates a border.
