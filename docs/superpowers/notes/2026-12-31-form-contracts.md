# Verify reusable AcroForm contracts

For `iq3v`, use the [two-page order form](../../../README.md#build-a-two-page-order-form)
as a template with existing answers. Run [`describeTemplate`](../../../README.md#export-an-acroform-field-inventory)
and [`fillChecked`](../../../README.md#validate-acroform-answers-with-json-schema)
on the same bytes. Each helper closes its document. These checks use
Node.js 24.16.0 and the repository's development dependency on Ajv.

```sh
npm test -- test/field-inventory.test.ts test/answer-schema.test.ts test/form-create.test.ts test/readme-api.test.ts
```

## Compare the order form before and after filling

The [seven widgets](2026-12-30-field-creation.md#inspect-the-saved-order-form)
produce the following six inventory entries in order. Only five names
appear in `schema.properties`. The middle column shows what to inspect
before filling. The last column gives `Field.Value` after reopening
the bytes from `fillChecked` with the README's JSON input.

| Full name | Version 1 inventory | Saved answer |
|---|---|---|
| `order.code` | `name: 'code'`, `flags: 16777218`, `required: true`, `comb: true`, `maxLen: 6` | `'CD5678'` |
| `order.packed` | Checkbox with `options: ['Packed']` | `false` |
| `order.city` | Fixed combo with `YRK` displayed as York, then `Leeds` in both roles | `'YRK'` |
| `order.docs` | Multiselect list with Invoice, Receipt and Manifest | `['Receipt']` |
| `order.method` | One radio group with `['pickup', 'delivery']` | `'pickup'` |
| `reset` | Pushbutton | Excluded from the schema |

Deep-compare `describeTemplate` on the input and the filled PDF. Both
exports were unchanged. Compare the five answers independently. A schema
comparison alone would also pass if the fill did nothing.

Use fresh copies for the following checks.

- Omit `order.code` or supply `{ order: { code: 'CD5678' } }`. Both fail.
  Passing just `{ 'order.code': '' }` succeeds and retains the other
  defaults. A seven-character string also survives saving in full.
  Check the six visible cells separately.
- Replace `'YRK'` with `'York'`, supply `'Packed'` as a checkbox answer,
  add `reset` or set `order.docs` to `null`. Each fails validation.
- For `order.docs`, both `[]` and `['Invoice', 'Invoice']` survive a
  round trip. For `order.method`, `'Off'` clears the selection.
  [Batch filling](../../../README.md#fill-a-pdf-template-from-records)
  also accepts `null` to clear a field. That input has a different contract.

## Check the inventory walk

For `iq3v.1`, [inventory tests](../../../test/field-inventory.test.ts)
use [`buildFormPdf`](../../../test/helpers/build-form-pdf.ts). Remove
`/Parent` from `parent.child` while retaining the parent's `/Kids` link.
Give the parent `/Ff 4103` and `/MaxLen 24`. The child inherits read-only,
required, no-export and multiline flags and the length limit. Set both
entries to zero on the child and check that all four flags clear and
`maxLen` becomes zero. The [walk](../../../src/form.ts) carries effective
settings down the tree.

Keep a snapshot, edit an answer and compare the next snapshot. Then
add an option and check that only a fresh inventory gains it. Change a
display string on the old snapshot and verify the live option still
has its original label. [Editing flags](2026-12-18-form-template-editing.md#text-editing-flags)
give a second check of independence.

## Compare the schema with assignments

For `iq3v.2`, [schema tests](../../../test/answer-schema.test.ts) compile
the result with `new Ajv2020({ ownProperties: true })`. Compare validation
with the [field setters](../../../src/formfield.ts) for eligible keys.
Check read-only exclusions and required presence at the object level.

- Remove `/Opt` from `tags`, then try an empty array in the dictionary.
  Both inventories report `options: []`. In the first case arbitrary
  strings pass. In the second only an empty selection array passes.
- Make the first of two identically named fields read-only. The schema
  excludes that key. Test `constructor` and a required literal `__proto__`
  after JSON serialization. A trailing newline must fail the exact match.
- Set required and no-export together. The key stays required. Compare
  [filtered answer exports](../../../README.md#exclude-fields-from-form-data-exports)
  separately. A PDF without a form produces an empty inventory and
  accepts only the empty answer object.

### Compare local and inherited radio exports

Move `color` under `parent` using indirect `/Kids` and `/Parent`
references. Keep the two widget states `Red` and `Green`. Put
`/Opt [(r) (g)]` on the radio group, then repeat with it on the parent
alone. The inventory lists `['r', 'g']` in both cases.

With local options, the schema permits `Off`, `r` and `g`. With inherited
options it adds `Red` and `Green`. Assigning `Green` in the latter case
reads back as `g`. This difference persisted after saving and reopening
(`egxu`). Check `radioAssignments` alongside `buttonChoices` when changing
the [schema generator](../../../src/answerschema.ts).
