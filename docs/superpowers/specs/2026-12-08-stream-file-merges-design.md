# Stream eligible PDF file merges

> [Check publication and
> reopening](../notes/2026-12-19-whole-document-merge.md#check-publication-and-reopening) with
> exclusive output and separate input and output limits.

> `qgqh.6` · [File thresholds and fallback options](../../../README.md#merge-pdf-files-on-disk)
> · [Current verification checks](../notes/2026-12-19-whole-document-merge.md#large-file-checks)
> · [Repeated input at the 64 MiB boundary](../notes/2026-12-19-whole-document-merge.md#merge-the-same-file-twice)
> (`hkyg`). Count each occurrence for both page order and total input size.

Expose `mergePdfFiles(inputPaths, outputPath, options?)` beside the Node file helpers. Use the existing whole-document merge rules for page order, navigation, attachments, first-input catalog settings and compatible XFA packets. The file helper owns its inputs until it finishes writing the result.

For at least two regular input files totaling 64 MiB or more, open every input in place and preserve unchanged stream ranges through copying and ordinary classic serialization. Require a distinct output and compatible options. Use the buffered merge for smaller jobs, output aliases and specialized saves. Preserve input limits, cancellation, atomic publication and exclusive creation. Verify an output above 2 GiB with an independent reader and record its page order and peak resident memory.
