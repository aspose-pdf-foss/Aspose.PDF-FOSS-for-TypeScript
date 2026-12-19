# Long-operation control verification

The [public guide](../../../README.md#cancel-operations-and-report-progress)
shows a timer and a synchronous stop request. The [method table](../../../README.md#cooperative-async-methods)
lists the pairs available in this checkout.

## Check the original contracts

Run from the repository root with the development dependencies installed.

```sh
npm test -- test/checkpoint.test.ts test/operation.test.ts test/control- test/readme-api.test.ts
```

On 17 December 2026, 208 tests in 13 files passed on Node.js 24.16.0.
The [checkpoint design](../specs/2026-11-10-cooperative-checkpoint-design.md)
and [integration design](../specs/2026-11-10-long-operation-controls-design.md)
record the original scope.

| Issue | What to exercise | Checks |
| --- | --- | --- |
| `u34c.1` | Abort before a notification, in its callback and during the event-loop turn. Verify a fresh snapshot, error identity and primitive `cause` through recovery catches. | [Checkpoints](../../../test/checkpoint.test.ts), [runners](../../../test/operation.test.ts) |
| `u34c.2` | Compare sync results with resolved values, check pre-abort against saved bytes and the modified flag, and let a queued immediate run. | [Original 35 pairs](../../../test/control-api.test.ts) |
| `u34c.2` | Select TIFF pages 1 and 3. Check both document page numbers and counts. Stop Markdown at final assembly and preserve tagged elements spanning pages. | [Render](../../../test/control-render.test.ts), [export](../../../test/control-export.test.ts) |
| `u34c.2` | Compare issue order and nested operation names. Save and reopen after stopping an in-place conversion or optimization. | [Validation](../../../test/control-validation.test.ts), [conversion](../../../test/control-convert.test.ts), [optimization](../../../test/control-optimize.test.ts) |
| `u34c.2` | Cancel at the last partial rectangle placement. Compare pre-abort and started Flow reuse. Verify surviving fields separately from XFA removal. | [Imports and layout](../../../test/control-import.test.ts), [XFA](../../../test/control-xfa.test.ts) |
| `u34c.2` | Retry serialization and verify signed prefixes. Abort a file conversion before publication and compare destination and sidecar files. | [Save modes](../../../test/control-save.test.ts), [Node helpers](../../../test/control-node.test.ts) |

## Check later additions

The source inventory on 17 December has 26 document, 10 page and four flow
instance methods with an `Async` suffix and synchronous partners. All 40
have rows in the cooperative table. The original matrix covers 35. The other
five have dedicated tests for [thumbnails](../../../test/thumbnails.test.ts),
[pixels](../../../test/raster-pixels.test.ts), [plain text](../../../test/plaintext.test.ts),
[navigation](../../../test/navigation-audit.test.ts) and [Excel](../../../test/xlsxexport.test.ts).
Static `Document.OpenAsync` handles an asynchronous key provider separately.

Also test cancellation inside the shared operations. Abort during
[`figureTags`](2026-12-19-reflow-figures.md#crop-ownership-and-size) before
the first crop, then during [page-tree balancing](2026-12-19-page-layout-and-output.md#balanced-page-trees)
on a standalone save. Check the abort reason and retry on the same input.

## Reproduce the examples

Compile the two examples against [the package exports](../../../src/index.ts).
With [three colour pages](../../../test/helpers/control-fixtures.ts), the
successful export matched `ToTiff()` byte for byte. With 80 blank pages
and a 1 ms timeout, the wrapper returned `undefined`. The number of pages
rendered before cancellation depends on timing.

Passing a stop predicate that always returns true to `validateWhileAllowed`
produced a `Tagged` issue on the untagged colour pages without calling the
predicate. On the [tagged input](../../../test/helpers/build-multipage-tagged-pdf.ts)
the same predicate caused an `AbortError` at the first rule checkpoint.
