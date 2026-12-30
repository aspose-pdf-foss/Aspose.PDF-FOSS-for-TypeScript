# Review changes after signing

Run [reviewChanges](../../../README.md#review-changes-after-signing) on
the stored PDFs. The three checks in `eent` have different inputs.

| Issue | Input | Evidence |
|---|---|---|
| `eent.1` | [Object changes](../../../src/unsignedcontent.ts) since the greatest usable signed extent | Current page positions, annotations, widgets and field names. Check [field order, shared resources and inherited values](../../../test/verify.test.ts). |
| `eent.2` | [Signed and current page images](../../../src/shadowanalysis.ts) for each eligible signature | [Appearance tests](../../../test/shadowanalysis.test.ts) cover suppression, replacement, overlay evidence and skipped pages. See the [design](../specs/2026-11-23-shadow-analysis-design.md) and [plan](../plans/2026-11-23-shadow-analysis.md). |
| `eent.3` | [Original dictionary tokens and confirmed footers](../../../src/sigstructure.ts) | [Structure tests](../../../test/sigstructure.test.ts) check gaps, dictionary binding and trailing bytes. See the [design](../specs/2026-11-23-signature-structure-design.md) and [plan](../plans/2026-11-23-signature-structure.md). |

```sh
npm test -- test/verify.test.ts test/shadowanalysis.test.ts test/sigstructure.test.ts
```

## Compare saved edits

Open [buildClassicPdf(2)](../../../test/helpers/build-pdf.ts). On page 1 use
`Graphics().setFillColor([1, 0, 0]).drawRect(30, 30, 10, 10).fill().apply()`.
Sign with the [EC test signer](../../../test/helpers/build-signer.ts) and
keep the bytes from `Save()`. Start each edit by reopening those same bytes.
Use `Save({ incremental: true })` for the four document edits. For the last
row append the six ASCII bytes directly to a copy of the signed file.

| Input | Object changes | `unsignedContent` | Appearance or structure |
|---|---:|---|---|
| Original | 0 | All arrays empty | No later revision to compare |
| Page 2, `AddTextNote({ rect: [15, 15, 30, 30], contents: 'review' })` | 2 | Page 2, `Text` annotation | No findings |
| Page 1, `AddSquare({ rect: [25, 25, 45, 45], fill: [0, 0, 1], width: 0 })` | 4 | Page 1, `Square` annotation | `hide-and-replace` on page 1 with `overlay: true` |
| `Reorder([2, 1])` | 1 | All arrays empty | Two `replace` findings, both without overlay evidence |
| `SetMetadata({ title: 'edited' })` | 3 | All arrays empty | No findings |
| Two spaces followed by `test` | 0 | All arrays empty | `appended-data` at the original length plus two |

In this run all six reports had valid `integrity` and `signature`, unchecked
`chain`, and no skipped pages. Only the original had `coversWholeFile: true`.
Compare [two approvals](2026-12-23-signing-and-verification.md#compare-the-two-write-paths)
to see which report can receive a summary. For a [standalone timestamp](2026-12-19-document-timestamps-and-fields.md#check-the-stored-revision)
use `VerifyDocumentTimestamps()` and check its own `structureFindings`.

## Check attribution limits

- **Page order (`eh7e`).** The swap modifies only the page-tree node.
  The current summary misses the moved pages. Comparison pairs positions.
  Removing page 1 instead gives `replace` at position 1 and `hide` at 2,
  even though the page originally at position 2 survives.
- **Inline notes (`mybh`).** Before signing, add a text note on page 2 and
  store its dictionary directly with `page.Dict.set('Annots', [note.Dict])`.
  Reopen and change the note's `Contents` from `'before'` to `'after'`.
  After an incremental save the note reads `'after'`. The summary includes
  page 2 but omits the annotation. Compare the indirect note above.

Check the [source bytes](../../../README.md#inspect-pdf-structure-before-recovery)
if revision evidence is missing. A [recovery scan](2026-12-17-damaged-pdf-recovery.md#keep-the-failure-paths-separate)
can leave no cross-reference history. Keep the received PDF for all coverage checks.
