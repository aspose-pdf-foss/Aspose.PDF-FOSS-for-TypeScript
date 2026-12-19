# Preserve XFA page masters across document merges

> `qgqh.7` · [XFA compatibility and layout](../../../README.md#merge-compatible-xfa-forms)
> · [Current verification checks](../notes/2026-12-19-whole-document-merge.md#xfa-bindings-and-page-masters)

Each input starts on a fresh page and retains the page dimensions, content areas, master fields and body layout that its own template produces. Distinct compatible masters are supported. Requiring identical masters would exclude forms with different page sizes and footers. Flattening the inputs would lose editable XFA data.

Compose a single root page set, with unambiguous targets for each source section. Preserve data bindings and keep copied AcroForm widgets associated with the right fields. Report the input and the conflict when the combined template cannot reproduce the individual layouts. Use separately rendered positioned and flowed sources as the expected result for save-and-reopen tests.
