# Page archive implementation plan

> For `2fen.4`, [verify the page manifest](../notes/2026-12-30-content-exchange.md#verify-the-page-manifest)
> across PDF, split and render modes. Include a repeated tagged page.

> `8v1q.2` adds per-call renderers with private snapshots and bounded RGBA output.
> See the [backend checks](../notes/2026-12-17-image-placement-and-raster-tools.md#img2--check-the-backend-boundary).

`Document.ExportPageArchive` writes a stored ZIP with a version 1 `pages`
manifest. PDF mode copies one file per selected page or one file for the
whole selection. Split mode uses the same [source page groups](../specs/2026-11-30-document-segments-design.md)
as `SplitBy`, including the blank separator policy. Raster mode uses the
existing `ToImage` encoders. File paths are based on output position, and
the manifest retains the original 1-based page numbers and SHA-256 digests.

`Document.ReadPageArchive` returns the ordered manifest and verified payloads.
It checks the schema, entry names, membership, sizes and digests before
returning any result.

1. Cover source order and repeats, deterministic bytes, editable PDF links
   and fields after reopen, split boundaries, and encoded raster output.
2. Share selection and rendering behavior with the current APIs. Charge
   archive entry, member and ZIP byte limits as output is produced, and bound
   explicit raster dimensions before creating the canvas.
3. Verify that reader limits apply to all members and that corrupt or
   unexpected entries fail. Update the API inventory, README and changelog,
   and run both quality gates on main before closing `2fen.4`.
