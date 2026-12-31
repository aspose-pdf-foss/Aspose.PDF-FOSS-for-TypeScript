# Signed saves and file output verification

For the underlying append, including original byte preservation and
revision boundaries, see [incremental save verification](2026-12-18-incremental-save.md).
[Compare repeated saves with chained appends](2026-12-18-incremental-save.md#compare-two-saves-with-two-appends)
and [trace a historical approval](2026-12-19-historical-adobe-signatures.md#track-metadata-and-rotation)
through two edits.
For [timestamped revisions](2026-12-19-document-timestamps-and-fields.md),
compare the token's covered bytes with the final file and inspect the saved
field and widget together.

Epic `cqzf` closed on 27 November 2026. At `a1fd2c7b`, type checking passed
and the Windows run reported 27,349 passing tests and three skips.
The [revision guide](../../../README.md#save-a-reopened-signed-pdf) describes
what goes into the PDF. The [file output guide](../../../README.md#write-a-pdf-to-disk)
describes what happens to the destination.

For [approval clearing](../../../README.md#clear-an-approval-signature)
and [selective rights removal](../../../README.md#remove-reader-usage-rights),
compare the preview with the saved revision. Both edits can preserve a
valid signature while changing its whole-file coverage. Earlier revisions
retain the removed data. See the [edit regressions](2026-12-17-signature-evidence-and-edits.md).

## Implementation and regression tests

| Issue and change | Implementation | Evidence |
|---|---|---|
| cqzf.1 · [Preservation on reopen](../specs/2026-11-27-reopened-signature-detection.md) | `5916ebf5` | [Signature survival](../../../test/sign-incremental-survival.test.ts) checks exact bytes for an untouched signature, nested inherited values without flags, flag-only inputs and unsigned controls. A trailer-only change still produces an update. |
| cqzf.2 · [Ordinary saves and form edits](../specs/2026-11-27-default-signed-save.md) | `23166d68` and `7ea2de1d` | [Certification](../../../test/sign-incremental-survival.test.ts) checks the original prefix, the saved field value, the digest and both DocMDP outcomes. The suite also exercises live form removal, incompatible options, redaction and sanitization. |
| cqzf.3 · [File replacement](../specs/2026-11-27-atomic-pdf-output.md) | `9c772b9c` | [PDF file output](../../../test/atomic-pdf-output.test.ts) injects partial writes, flush failures and rename failures with and without a previous file. It checks directory contents, permissions, links and successful reopening. |
| cqzf.4 · [Node output options](../specs/2026-11-27-atomic-node-output.md) | `a1fd2c7b` | [Helper options](../../../test/node-output-options.test.ts) and [staged writes](../../../test/node-staged-output.test.ts) exercise occupied destinations, competing writers, cancellation, partial batches and cleanup errors before and after publication. |

## What to check on reopened output

1. Compare an untouched signed file byte for byte. After an edit, compare
   the original against the prefix and read the changed field from the result.
   The [signature test](../../../test/sign-incremental-survival.test.ts)
   hashes the two covered ranges and verifies the detached signature.
   A permitted form fill and a forbidden edit can both preserve the digest.
2. Check [encrypted revisions](../../../test/sign-encrypted.test.ts) and
   [async recipient credentials](../../../test/pubsec-async.test.ts).
   An automatic append can require `SaveAsync` even with no edits.
3. Exercise [incremental refusals](../../../test/save-incremental.test.ts)
   and [page-tree balancing](../../../test/save-balanced-pages.test.ts).
   After a removal operation, inspect the [standalone bytes](../../../test/sanitize-saved-bytes.test.ts).
   [Sanitization](../../../test/sanitize.test.ts) rejects empty signature fields too.
   A successful pass requires a standalone save even with zero removals.
   [Check the reopened objects](2026-12-30-hidden-data.md#check-what-survives)
   for hidden widgets and page associations.
4. For filesystem failures, compare the directory entries as well as file
   contents. On a successful exclusive link followed by failed cleanup, the
   destination already holds a complete file. For a failed batch, examine
   earlier outputs and the conflicting name independently.

## Later file writers

The original 18 Node writers were joined by `mergePdfFiles` in `ac063da4`.
Compare the [buffered and streamed paths](2026-12-19-whole-document-merge.md#large-file-checks)
on both sides of the combined input threshold.
[Merge tests](../../../test/merge-pdf-files.test.ts) cover exclusive output
and cancellation. [Seekable input tests](../../../test/seekable-open.test.ts)
cover saving over an input path with live readers and discarding incomplete
output when a later read fails. Both buffered and streamed output use the
[shared file writer](../../../src/fileoutput.ts).

## Reproduce the checks

From the repository root, run the focused set below or use `npm test` for the
full suite. The focused run includes the [README export checks](../../../test/readme-api.test.ts).

```sh
npm run typecheck
npm test -- test/sign-incremental-survival.test.ts test/save-incremental.test.ts test/sign-encrypted.test.ts \
  test/pubsec-async.test.ts test/sanitize.test.ts test/sanitize-saved-bytes.test.ts \
  test/save-balanced-pages.test.ts test/atomic-pdf-output.test.ts test/node-output-options.test.ts \
  test/node-staged-output.test.ts test/merge-pdf-files.test.ts test/seekable-open.test.ts \
  test/readme-api.test.ts
```

On Windows the PDF output suite skips three POSIX cases covering changes
to mode bits during serialization, creation permissions and umask, and
filenames that cannot be represented as UTF-8. Symbolic link tests also
depend on the account's ability to create links.
