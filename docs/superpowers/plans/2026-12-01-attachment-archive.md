# Attachment archive implementation plan

`ExportAttachmentArchive` writes a ZIP with a version 1 JSON manifest and
one payload per embedded document-level file specification.
`ImportAttachmentArchive` validates the complete archive and stages the
PDF object changes before publishing them.

1. Add public tests for a saved and reopened archive round trip with aliases,
   Unicode filenames, optional dates and catalog associations. Cover all
   collision policies and verify that a late conflict or limit failure leaves
   the destination unchanged.
2. Share filespec construction, name-tree handling and ZIP processing with the
   current library. Validate manifest paths, checksums and load limits before
   publishing the staged name tree and associated-files array.
3. Document the manifest and verify the full suite and typecheck on main
   before closing `2fen.3`.
