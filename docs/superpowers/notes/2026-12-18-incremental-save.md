# Incremental save and revision verification

Epic `msdn` covers object comparison, appending, reading the revision chain
and preserving earlier signed bytes. Start with the [unsigned example](../../../README.md#save-an-incremental-revision).
For the current defaults on protected files, see
[signed saves and file output](2026-12-16-signed-saves-and-file-output.md).

## Check an edit at three levels

1. **Bytes** — Save a one-page PDF. Run `turnFirstPage` on those bytes.
   The output starts with every byte of the input. The appended section
   contains the new page dictionary, a classic xref table and a trailer
   whose `/Prev` points to the original xref. Repeat with a compressed base.
2. **Live state** — Save twice from one open document. Both saves use
   the same baseline. To retain both edits, open the first result before
   making the second. With an initial rotation of 0, the
   [comparison example](../../../README.md#inspect-earlier-revisions)
   should report 0 → 90 for the first append and 90 → 180 for the next.
3. **History** — Reopen the last result. For this ordinary three-section
   chain, compare each `length` with the corresponding saved byte count.
   Reopen the prefixes and inspect the rotations. A linearized file can
   have multiple sections on first write. A damaged section can yield an
   estimated end. Neither case supports inferring edits from a count alone.

| Issue | What to verify | Implementation and tests |
|---|---|---|
| `msdn.1` | Reopen with the original credentials and checked layout. Compare both maps through the same serializer. A direct `Dict.set` bypasses mutation tracking. Reordered dictionary keys can cause an extra replacement. | [Design](../specs/2026-09-03-incremental-save-delta-design.md), [plan](../plans/2026-09-03-incremental-save.md), [serializer](../../../src/serialize.ts) |
| `msdn.2` | Separate added, replaced and freed numbers. Keep a replacement's original generation. Increment it for an `f` row. A changed orphan stays in the delta. Removing a page alone leaves its object in the map. | [Comparison](../../../src/incrementaldelta.ts), [delta tests](../../../test/incremental-delta.test.ts), [generation tests](../../../test/incremental.test.ts), [free entries](../../../test/xref-free-entries.test.ts) |
| `msdn.3` | Inspect the live `/Root` and `/Info` references, including a cleared `/Info`. Preserve the base ID and encryption reference where present. Check the source limits before emitting an append. | [Writer](../../../src/incremental.ts), [save tests](../../../test/save-incremental.test.ts), [load limits](../../../test/append-load-limits.test.ts) |
| `msdn.4` | Follow primary `/Prev` links and reverse the walk. Scan from the parsed section end so binary xref data containing `%%EOF` cannot truncate a prefix. A hybrid `/XRefStm` supplements its table. | [Xref reader](../../../src/xref.ts), [revision tests](../../../test/revisions.test.ts) |
| `msdn.5` | Reopen a signed PDF, edit it and verify the earlier signature after one and two appends. Check that the edit persists. An earlier valid digest can coexist with `coversWholeFile: false`. Check DocMDP and FieldMDP separately. | [Save policy](../../../src/document.ts), [signature survival](../../../test/sign-incremental-survival.test.ts), [signature evidence](2026-12-17-signature-evidence-and-edits.md) |

## Check the selected save path

For a signature or document timestamp, [trace the field and widget](2026-12-19-document-timestamps-and-fields.md#follow-an-incremental-append).
Verify both the original byte prefix and page membership after reopening.

- An unchanged ordinary unsigned input can acquire an empty `0 0` xref
  subsection on explicit append. An unchanged reopened signed or AppendOnly
  input on the preservation path returns its original bytes.
- New and recovered inputs need a standalone save and reopen. A rebuilt
  xref leaves `Revisions` empty. Object-level recovery can retain the
  chain while still blocking append. Immediately after signing, save the
  sealed bytes and reopen before editing.
- Supported encrypted appends reuse the file key. Test the original
  credential against the output. See [encrypted signing](../../../test/sign-encrypted.test.ts)
  and the [asynchronous key path](../../../README.md#open-a-pubsec-pdf-with-an-external-key).
  AESV4 requires an explicit standalone output choice.
- An append preserves old content. For applied redactions, sanitization,
  PDF 2.0 migration or changes to encryption or layout, follow the
  [rewrite guidance](../../../README.md#choose-a-standalone-rewrite).
- [Page-tree balancing](2026-12-19-page-layout-and-output.md#balanced-page-trees)
  requires standalone output. Check that `balancePageTree: false` keeps
  the ordinary append path and that enabling it rejects an incremental save.
  Repeat with the [historical Adobe fixtures](2026-12-19-historical-adobe-signatures.md#compare-a-rotation-with-a-rewrite)
  to check the default choice and the effects on signature coverage.

## Reproduce the checks

```sh
npm test -- test/incremental-delta.test.ts test/incremental.test.ts test/save-incremental.test.ts test/revisions.test.ts test/sign-incremental-survival.test.ts
npm test -- test/xref-free-entries.test.ts test/qpdf-goldens.test.ts test/append-load-limits.test.ts test/sign-encrypted.test.ts
```

The [qpdf comparisons](../../../test/qpdf-goldens.test.ts) reproduce
committed PDF bytes without running qpdf. The [fixture record](../../../test/fixtures/qpdf/PROVENANCE.md)
distinguishes the three appends from the encrypted standalone rewrite.
With qpdf installed, inspect the deletion independently.

```sh
qpdf --check test/fixtures/qpdf/freed-object.pdf
qpdf --show-xref test/fixtures/qpdf/freed-object.pdf
```

Expect object 5 to be absent and 6 to remain visible. A clean syntax
report alone cannot establish that the intended object disappeared or
that an earlier signature remains valid.
