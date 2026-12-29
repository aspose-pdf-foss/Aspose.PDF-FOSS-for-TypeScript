# AcroForm fields — enumerate and fill

> **Current behaviour (upwl.1–4).** A terminal can share its answer across widgets. Splitting and cloning create independently editable fields.
> [README](../../../README.md#choose-a-form-editing-workflow) · [Verification](../notes/2026-12-18-form-template-editing.md#field-identity-and-page-ownership)

**Issue:** aspose-pdf-foss-for-ts-jh9
**Date:** 2026-06-11
**Status:** Approved

## Goal

Read the `/Catalog /AcroForm` field tree, enumerate fields (name, type,
value), and set values for text fields, checkboxes, radio groups, and
choice fields. Values are written to the live field dicts so they survive
`Save()`. The original implementation relied on `/NeedAppearances`.
The [current API](../../../README.md#create-and-fill-acroform-fields)
generates text and choice appearances and selects button states.
See the [saved template checks](../notes/2026-12-18-form-template-editing.md#enumerate-and-fill-a-template).

## Scope

- `src/form.ts` walks the tree and exposes `Form`. `src/formfield.ts`
  implements `Field` and its subclasses. `Document.Form` builds a fresh view.
- Settable: text (Tx), checkbox (Btn), radio group (Btn + radio flag),
  choice (Ch, single and multi-select).
- Read-only enumeration for pushbuttons, signatures, unknown types
  (setter throws `UnsupportedFeatureError`).
- Outside the original scope were appearance-stream generation, field creation/deletion,
  flattening, JavaScript/calculation actions, XFA,
  rich text (`/RV`), field flags API beyond what classification needs.
- On a [hybrid form](../../../README.md#edit-a-hybrid-form), the field
  tree and saved XFA dataset can hold different values. Use the
  [dataset API](../../../README.md#write-saved-xfa-dataset-fields)
  to edit the native answer separately (`txgg`).

## API

```ts
export type FieldType =
  'text' | 'checkbox' | 'radio' | 'choice' | 'pushbutton' | 'signature' | 'unknown';

export class Field {
  readonly Name: string;      // partial name (/T), '' when missing
  readonly FullName: string;  // non-empty partial names joined with '.'
  readonly Type: FieldType;
  readonly Dict: PdfDict;     // the live terminal field dict (escape hatch)
  get Value(): string | string[] | boolean;
  set Value(v: string | string[] | boolean);
  get Options(): string[];
}

export class Form {
  get Fields(): Field[];                     // terminal fields, tree order
  Get(fullName: string): Field | undefined;  // exact FullName match
}

// Document:
get Form(): Form  // built fresh from the live catalog on each access
```

`Document.Form` rebuilds the tree per access (field trees are small);
`Field` objects are live handles over the real dicts, mirroring `Page`.
No `/AcroForm` in the catalog → a `Form` with `Fields: []`.

## Field-tree walk

- Resolve catalog `/AcroForm` (dict, possibly via ref) → `/Fields` array.
- Descend into child dictionaries with `/T`, `/Kids` or `/FT`. This also
  covers unnamed groups. A widget alone contributes no field name.
- A field whose kids are all widgets (or that has no kids) is **terminal**
  and becomes a `Field`. Non-terminal fields contribute only their name
  segment.
- `/FT`, `/Ff`, `/V` are inheritable: carried down during the recursion
  (no reliance on `/Parent` backlinks).
- `FullName` joins non-empty `/T` segments with `.`; a missing `/T`
  contributes nothing to the path.
- Cycle-guarded via a seen-set of dicts; non-dict or unresolvable entries
  are skipped silently (same tolerance as `Page.Annotations`).

## Type classification

From inherited `/FT` and `/Ff` (default 0):

| FT  | Ff bits                  | Type       |
|-----|--------------------------|------------|
| Tx  | —                        | text       |
| Btn | bit 17 (1<<16) set       | pushbutton |
| Btn | bit 16 (1<<15) set       | radio      |
| Btn | neither                  | checkbox   |
| Ch  | —                        | choice     |
| Sig | —                        | signature  |
| other/absent | —               | unknown    |

## Value getter

- **text**: `/V` text string decoded with `decodePdfText`; `''` when
  absent or not a string.
- **checkbox**: `true` iff `/V` is a name other than `Off`.
- **radio** returns the selected export when available, the state name
  otherwise, or `''` for an absent selection. An explicit `Off` reads as `'Off'`.
- **choice**: `/V` string → decoded string; `/V` array → `string[]` of its
  decoded string elements; `''` when absent.
- **pushbutton / signature / unknown**: `/V` decoded when it is a string
  or name, else `''`.

## Value setter

General rules: the value is written to the terminal field dict (`/V`);
a JS value whose type does not match the field type throws `TypeError`;
pushbutton/signature/unknown throw `UnsupportedFeatureError`. Widgets of
a field are the field dict itself when merged (the common single-widget
case: the dict has `/Subtype /Widget`) or the `/Kids` entries otherwise.

- **text** takes a string, writes `/V` with `encodePdfText` and
  regenerates the widget appearance.
- **checkbox** takes a boolean. For `true`, `/V` uses the first widget's
  marked state or `Yes`. Each `/AS` uses its own marked state if present
  or falls back to the field's selection. For `false` all use `Off`.
- **radio** takes `'Off'` or an export. The first matching export wins.
  Without a local `/Opt`, the setter also checks normal appearance names.
  It writes the selected state name to `/V` and sets each widget's `/AS`
  to that state if present, or `Off`. An unknown answer throws `RangeError`.
- **choice** (`string | string[]`): an array is allowed only when the
  multi-select flag (bit 22, 1<<21) is set, else `TypeError`. When `/Opt`
  exists and the field is not an editable combo (combo bit 18 (1<<17) +
  edit bit 19 (1<<18)), each value must be an `/Opt` export value, else
  `RangeError`. `/V` ← string or array of strings; any `/I` entry is
  deleted before the appearance is regenerated.

A value edit leaves an existing `/NeedAppearances` flag alone.
`Form.GenerateAppearances()` removes it. Reacquire the form after
another handle changes the [password flag](../notes/2026-12-18-form-template-editing.md#verify-password-masking).

## Options getter

- **choice**: `/Opt` entries; a `[export, display]` pair contributes its
  export (first) element; strings decoded; non-conforming entries skipped.
- **checkbox / radio** return distinct exports in widget order. A button
  `/Opt` string can differ from its corresponding marked state.
- **other types**: `[]`.

## Error handling

- Enumeration skips unresolved and repeated nodes and enforces the
  document's `maxNestingDepth` limit.
- Setter validation errors (`TypeError`, `RangeError`,
  `UnsupportedFeatureError`) leave the document unmodified.
- [Open encrypted forms](../../../README.md#open-encrypted-pdfs) with the
  appropriate credential. The field API reads decrypted values. Ordinary
  saves preserve supported input encryption.

## Testing

New fixture `test/helpers/build-form-pdf.ts`: a classic-xref one-page PDF
with a text field, a checkbox (with `/AP /N` Off/Yes states), a radio
group (two kid widgets, distinct export values), a choice field with
`/Opt`, and a hierarchical `parent.child` text field whose `/FT` lives on
the parent.

`test/form.test.ts`:

1. Enumeration lists all terminal fields with correct
   Name/FullName/Type/Value; `Form.Get` finds by FullName.
2. Inherited `/FT`/`/V` resolve through the hierarchy (`parent.child`).
3. After a text edit and reopen, check `/V` and `/AP`. An initially
   absent `/NeedAppearances` stays absent.
4. Checkbox `true`/`false` → `/V` and `/AS` flip to `Yes`/`Off`;
   round-trips; NeedAppearances untouched by button-only edits.
5. Radio set to each export value → `/V` set, the matching widget's `/AS`
   on, the other `Off`; invalid value → `RangeError`.
6. Choice set to a valid option round-trips; invalid option →
   `RangeError`; array on non-multiselect → `TypeError`.
7. Type mismatches throw `TypeError`; signature/pushbutton setters throw
   `UnsupportedFeatureError`.
8. Document without `/AcroForm` → `Form.Fields` is `[]`.
9. `Options` returns choice and button exports. Compare button state names separately.

README gets a short Form usage section.
