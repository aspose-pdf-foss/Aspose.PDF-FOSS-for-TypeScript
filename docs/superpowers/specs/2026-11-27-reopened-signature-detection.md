# Reopened signatures on explicit incremental save

> Implemented in `5916ebf5` for `cqzf.1`. [Preservation on reopen](../../../README.md#save-a-reopened-signed-pdf)
> · [Regression tests](../notes/2026-12-16-signed-saves-and-file-output.md)
>
> The reader checks the original field tree, including inherited values. Empty fields and zero placeholders alone preserve ordinary unsigned behavior.

For `cqzf.1`, a caller who explicitly requests an incremental save of an
untouched reopened PDF should receive the original byte image when the source
declares AcroForm AppendOnly or a signature field binds a byte range. A field
may be nested, and a producer may omit SigFlags. This is a structural check.
Cryptographic verification remains a separate operation.

Use the authenticated incremental baseline to identify the source and compare
the live trailer and objects before returning those bytes. This also covers
edits made through live dictionary handles. A real change follows the existing
incremental writer. [Default save selection](2026-11-27-default-signed-save.md) uses the same source evidence.
