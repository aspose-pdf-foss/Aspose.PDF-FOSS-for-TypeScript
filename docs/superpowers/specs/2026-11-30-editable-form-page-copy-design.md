# Editable AcroForms in extracted and merged pages

> **Current behaviour (upwl.3, upwl.4).** CloneField copies one widget to an existing page. Field cloning and renaming share action remapping with page copying.
> [README](../../../README.md#clone-a-field-within-or-between-pdfs) · [Verification](../notes/2026-12-18-form-template-editing.md#field-identity-and-page-ownership)

> For [interactive worksheet imports](../../../README.md#import-worksheets-as-interactive-forms),
> the copier also rebinds intact generated actions to renamed fields.
> Copying a total without its inputs preserves its display. See the
> [calculation checks](../notes/2026-12-16-interactive-worksheet-forms.md#calculation-order-and-fallbacks).

Beads `wfgf.2` covers `Document.ExtractPages` and the shared page importer used by `InsertPages`, `Append` and `Document.Merge`. In the baseline probe, each source exposed a text field named `customer.email`. After saving and reopening the extract, the page still had its widget but `Form.Fields` was empty. The merged output had a widget on each page and the same empty field list.

## Field identity

The agreed merge policy preserves both values independently. If two sources contain `customer.email`, the first retains its name and the second becomes `customer.email_2`. Use the first available suffix starting at 2. Reserve incoming names that can be kept as written, so resolving one collision does not force another field to change its name. If a terminal field blocks an incoming hierarchy, rename the conflicting path component and retain its descendants.

For extraction, the unit of identity is a source field. Copy only widget occurrences on selected pages and retain the ancestors needed to reach their field. For example, extracting `[2, 2]` from a document with a text field on page 2 produces two widgets of one field. Editing its value updates both copies. Separate input forms retain independent fields when merged.

## Copy and verify

Rebuild the AcroForm tree while copying page widgets. Register the same output widget object in the page annotations and the field tree. This matters for editing and appearance regeneration. Following a widget's original parent through the generic object copier can also reach siblings on omitted pages. Recreating fields through the public authoring API would discard producer-specific appearances and inherited properties.

Keep the surviving hierarchy, field types, flags, values, default values, choice options, widget appearance states and resources needed to edit or regenerate an appearance. Account for distinct source fonts registered under the same default resource name. Preserve the source documents and fields already present in an insertion target.

Verify the output by reopening it, locating fields by their fully qualified names, editing, saving and reopening again. Check widget identity on the output pages and the edited appearances as well as values. Include hierarchical and merged field/widget dictionaries, multi-page fields with omitted widgets, repeated pages, resource-name collisions and two same-name fields edited to different values.
