# Form field removal: Form.RemoveField

> `4nzl` · [Removal checks](../notes/2026-12-18-form-template-editing.md#removing-a-terminal-field) cover merged and separate widgets,
> calculation order and tagged-object cleanup. See [hybrid edits](../../../README.md#edit-a-hybrid-form)
> for `txgg` and the [saved output checks](../notes/2026-12-19-form-removal-and-flattening.md)
> for structure references (`hob8`, `4dqa`). [Measure default resource pruning](../notes/2026-12-19-form-removal-and-flattening.md#measure-default-resource-pruning)
> separately after field removal (`h7g5`).
> With a [tagged hybrid widget](../notes/2026-12-19-form-removal-and-flattening.md#compare-a-tagged-hybrid-widget),
> check the dataset even after the last AcroForm field is gone.
> [Compare direct removal with redaction](../notes/2026-12-16-redaction-coverage.md#compare-a-mark-over-a-shared-field).
> Both detach sibling widgets. A held Form can still list the field after redaction (`vh22`).

> **Current behaviour (upwl.1, upwl.2).** Detach one widget while others remain, or split the selected widgets into sibling fields. RemoveField still removes the entire terminal.
> [README](../../../README.md#split-shared-widgets-into-independent-fields) · [Verification](../notes/2026-12-18-form-template-editing.md#field-identity-and-page-ownership)

Closes `4nzl`. Picks up what `dbpr.1` deferred (see
`2026-07-27-form-field-creation-design.md`): Go has `Form.RemoveField`
(`form.go:725`) and no `dbpr` issue covered removal.

Creation validates, allocates and wires. Removal is the reverse of the wiring
half only — it unwires, and lets the mark-sweep in `Save()` collect what nothing
points at any more. Nothing is deleted from the object map, which is the model
the whole library runs on.

## API

```ts
Form.RemoveField(field: Field | string): boolean
```

The union mirrors `Page.RemoveAnnotation(a: Annotation | PdfDict)`. A string is a
terminal `FullName`, resolved through `Get`; a `Field` handle is used directly.

Returns `true` when a field was removed and `false` otherwise, so removal is
idempotent — a second call, an unknown name, or a handle whose field is already
gone all return `false` without touching the document. That follows
`RemoveAnnotation`, a documented no-op when the annotation is not on the page.
The `Add*` family throws on a bad name instead, but it throws to protect an
allocation that has not happened yet; here there is nothing to protect.

**Terminal fields only.** `Form.Fields` lists terminal fields and `Get` matches
terminal full names, so those are the names a caller can discover. Accepting
`'address'` as a subtree removal would widen the accepted name space past
anything the API exposes.

`RemoveField` treats a signature field like any other terminal field.
It skips the lock and signature-impact checks available through
[`PreviewSignatureEdit` and `ClearSignature`](../../../README.md#clear-an-approval-signature).

There is no `Page.RemoveField`. A radio group's widgets may sit on several
pages, so a field is not page-bound.

On success `Form` reruns `build()` and advances the document's field-tree
revision. Other form handles refresh on their next read. An array obtained
earlier keeps its old entries. See the [separate flattening case](../notes/2026-12-19-form-removal-and-flattening.md#surviving-actions-and-cached-fields).

## Module

New `src/formremove.ts`, exporting `removeField(doc, fieldDict): boolean`.

`formcreate.ts` is the creation machinery and `form.ts` is the facade; removal is
neither. This is the same split that gave `choiceopt.ts` and `fieldstyle.ts`
their own files. `form.ts` resolves a string to a `Field` through its own walk
and hands `removeField` a dict, so `formremove.ts` never re-derives full names.

## Algorithm

1. **Locate** the field dict by identity, walking `/AcroForm /Fields` down
   through `/Kids`, recording the container array and index at each level.
   Not found → `false`. Identity is what makes a stale handle (or one from
   another document) safe rather than a wrong deletion.
2. **Collect widgets.** A merged field/widget dict is its own widget; otherwise
   the resolved `/Kids` entries. Same rule as `Field.widgets()`.
3. **Detach widgets** from every page's `/Annots`. Unlink replies to
   the deleted widgets. The page reference `/P` is optional and a radio
   group can span pages.
4. **Splice** the field's own entry out of its container.
5. **Prune ancestors.** Walking back up the recorded chain, splice out each
   intermediate node whose `/Kids` is now empty, stopping at the first that is
   not. The root `/Fields` array is never removed, and an `/AcroForm` left with
   zero fields stays in the catalog — deleting it would only make the next
   `Add*` bootstrap it again.
6. **Clean references.** Pass the field, its widgets and pruned ancestors
   to `scrubCO` and `untagObjects`. A separate action can still reference
   a deleted widget through a Hide target (`iifw`).
7. Call `doc.markModified()` so incremental saves include the edit.

### Why /CO is load-bearing

`/CO` (calculation order, table 218) is an array of field refs reachable from
`/Root`. A leftover ref there keeps the removed field alive through `Save()`'s
mark-sweep, together with its widgets, and the saved file then carries a field
that is in no `/Fields` and has no `/Annots` entry — removed everywhere a
viewer looks and still present in the bytes.

The original fixture builds `/CO` by hand and checks it after `Save` and
`Open`. Current writers also emit it, including [calculated worksheet
fields](../../../src/xlsxcalculations.ts) and [paper forms barcodes](../../../src/paperbarcode.ts).

## Related cleanup

- **Structure tree.** The original design left this for `hob8`.
  [`untagObjects`](../../../src/structwrite.ts) now removes the widget's
  `/OBJR`, clears its flat `/ParentTree /Nums` slot and prunes structure
  elements emptied by the removal. [Flattening](../../../src/flatten.ts) can retag
  the appearance as page content because the ink survives.
  [Check object keys after removal](../notes/2026-12-19-form-removal-and-flattening.md#check-object-keys-after-removal).
  A split parent tree or an ID tree can retain a detached owner.
- **`/DR` fonts.** Shared resources can remain after the last field
  using them disappears. See [resource pruning](../../../README.md#prune-unused-form-resources).
- **XFA.** Removing an AcroForm field leaves the XFA packets intact
  (`txgg`). A hybrid PDF can still display the old answer in an XFA
  reader. Check [both representations](../../../README.md#choose-a-form-editing-workflow)
  before distributing the saved PDF. A later [review import](../notes/2026-12-19-form-removal-and-flattening.md#import-a-review-with-a-hybrid-field)
  skips the removed field even if the native dataset still has its answer.

## Testing

`test/form-remove.test.ts`, over the existing `buildBlankPage` and
`buildFormPdf` builders:

| Test | Asserts |
|---|---|
| removes a created field | gone from `Fields`, from `/AcroForm /Fields`, and its widget from the page `/Annots`; returns `true` |
| idempotent | a second call returns `false` and `Save()` stays byte-identical |
| unknown name / stale handle | `false`, document byte-identical |
| siblings survive | removing `address.city` leaves `address.zip` and the `address` node |
| ancestor pruning | removing the last child prunes `address`; a one-field `a.b.c` prunes `b` then `a` |
| radio group across pages | every widget leaves both pages' `/Annots`, parent leaves `/Fields` |
| `/Kids` widgets from a file | a `buildFormPdf` field whose widgets are `/Kids`, not a merged dict |
| `/CO` scrub | a hand-built `/CO` no longer names the field, and `Save`/`Open` shows it truly gone |
| handle overload | `RemoveField(field)` removes the same field as `RemoveField(name)` |
