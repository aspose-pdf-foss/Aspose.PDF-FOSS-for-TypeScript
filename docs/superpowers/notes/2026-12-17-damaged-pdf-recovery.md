# Damaged PDF recovery

Epic `dxfk` covers automatic recovery in [Document.Open](../../../src/document.ts).
Start with the [reader example](../../../README.md#check-and-repair-a-salvaged-document)
and the [report fields](../../../README.md#read-the-recovery-report).
The original designs describe successive stages of the implementation.
For the same samples, [compare source findings with recovery](2026-12-30-inspection-and-output.md#inspect-the-received-bytes)
before saving a repaired copy.

| Issue | Design and plan | What to verify today |
|---|---|---|
| `dxfk.1` | [Cross-reference scan](../specs/2026-08-07-xref-recovery-design.md) · [Plan](../plans/2026-08-07-xref-recovery.md) | [Scan](../../../src/recover.ts) for candidates. Preserve readable entries, including compressed entries. Retry older copies if the newest fails. See [xref recovery](../../../test/xref-recovery.test.ts). |
| `dxfk.2` | [Trailer synthesis](../specs/2026-08-10-trailer-rebuild-design.md) · [Plan](../plans/2026-08-10-trailer-rebuild.md) | [Rebuild](../../../src/rebuild.ts) only if a trailer cannot be recovered. Check [candidate order, Info, XMP and encryption](../../../test/trailer-rebuild.test.ts). |
| `dxfk.3` | [Object streams](../specs/2026-08-10-objstm-degradation-design.md) · [Plan](../plans/2026-08-10-objstm-degradation.md) | [Decode members](../../../src/objstm.ts) separately. Keep [stream losses](../../../test/objstm-recovery.test.ts) separate from failures at ordinary object offsets. |
| `dxfk.4` | [Provenance and mutations](../../../test/fixtures/corrupt/PROVENANCE.md) | [Pin source and damaged bytes](../../../test/corrupt-real.test.ts). Compare text with the producer's original, even when the page count matches. |

## Reproduce the checks

```sh
npm test -- test/recover.test.ts test/xref-recovery.test.ts test/rebuild.test.ts test/trailer-rebuild.test.ts test/objstm.test.ts test/objstm-recovery.test.ts test/corrupt-real.test.ts test/source-preflight.test.ts test/limits-parse.test.ts test/crypt-filter.test.ts test/object-parser.test.ts test/page-validate.test.ts
```

On 30 December 2026 [checkCopy](../../../README.md#check-what-survived-recovery)
ran on Node.js 24.16.0 with the [committed fixtures](../../../test/fixtures/corrupt/).
Both pristine sources
open without recovery. Each damaged file has one page, passes `Validate()`
and produces a full rewrite that reopens without recovery. The table records
the original report and the first page's extracted text after reopening.

| Damage | Trigger | Evidence | Text length |
|---|---|---|---:|
| Ghostscript pointer past EOF | `startxref-unreadable` | 18 rebuilt entries, no known loss | 93 |
| Destroyed trailer keyword | `xref-unparsable` | Chose catalog 1 and Info 2 (`info-dict`) | 93 |
| Prepended bytes | `xref-unparsable` | 18 rebuilt entries, no known loss | 93 |
| Cut inside a stream | `startxref-unreadable` | Object 16 appears in both `repaired` and `lost`. No Info survived. | 93 |
| qpdf object stream overwritten | `objstm-undecodable` | Container 1 yielded 2–9 and lost 10–13, including the font lookup. No sweep ran. | 0 |

A reconstructed entry identifies a candidate, even if its body is truncated.
A damaged stream can lose the header pairs needed to identify members.
Never infer the number of usable objects by subtracting the array lengths.
Compare page content independently of the [page-tree checks](../../../test/page-validate.test.ts)
and [repairs](../../../test/page-repair.test.ts).

## Compare the two opening methods

For each damaged file, compare `Document.OpenFile(path)` with
`Document.Open(readFileSync(path))`. Read `recovery.reason` and the first
page's text before calling `Close()`. Both methods gave the same primary
trigger and text length in each row. The four Ghostscript buffers had zero
known revisions. The damaged qpdf buffer retained one. Its only preflight
finding was at object 1, byte 15. The live tree passed despite the loss of
all 93 characters. See the [fixture origins](../../../test/fixtures/corrupt/PROVENANCE.md).

### Check offsets and member boundaries

- **Misdirected entry (`ttjy`, `dxfk.1`).** In [buildClassicPdf(2)](../../../test/helpers/build-pdf.ts)
  give object 4 the ten-digit cross-reference offset of object 6. Keep
  the rest of the table intact. Preflight reports a header mismatch for 4.
  `Open` currently accepts the other content stream, so both pages read
  `Page 2`. The tree passes and `recovery` is absent. Contrast this with a
  failed parse that triggers an alternate-offset lookup.
- **Catalog and metadata (`dxfk.2`).** Destroying the trailer keyword and
  truncating the tail both leave `rootCandidates: [1]`. Only the first
  retains Info object 2. Compare the [XMP fallback tests](../../../test/trailer-rebuild.test.ts)
  before inferring that missing document information is recoverable.
- **Padded header (`bsh6`, `dxfk.3`).** In [the member decoder](../../../src/objstm.ts)
  use an unfiltered stream with `/N 3` and ASCII payload
  `5 0 6 6 7 11  (Yes) true (No)`. Keep two spaces after `11`.
  `/First 14` yields all three members. With `/First 0` the fallback
  starts at 12 and reports 6 and 7 lost despite intact bodies.

## Check page-tree repairs

For `dmin.4`, [validate the live tree](../../../README.md#check-the-live-page-tree)
even when opening reports no recovery. Run the [validation](../../../test/page-validate.test.ts),
[repair](../../../test/page-repair.test.ts), [shared tree](../../../test/page-tree-shared.test.ts)
and [operation control](../../../test/control-validation.test.ts) suites.

1. Use [`buildRawPdf`](../../../test/helpers/build-page-tree-pdf.ts)
   with one valid leaf, one dead child and `/Count 7`. After repair
   the count is one and only the valid child remains. Repeat with
   `/Count 1`. Repair leaves the dead reference alone.
2. List the same leaf twice with `/Count 2`. Before repair the two
   page handles share a dictionary. After repair and reopening the
   dictionaries differ. For a link to an ancestor, expect removal
   of that edge and no extra page (`1lr9`).
3. Omit `/Type /Catalog` but keep the link to a valid page tree.
   The file opens with one page. Both a sound document and this
   broken catalog give an empty repair result. Only the sound one
   passes validation. A no-op repair preserves the incremental signing
   path on an untouched input.

To isolate the media box, use one page, a correct count and no box
on its parent. Inspect the raw leaf after a full rewrite.

| Leaf entry | Validation | Repair and reopened entry |
|---|---|---|
| Absent | `PageMediaBoxMissing` | Writes `[0 0 612 792]` |
| `/MediaBox null` | Pass | No fix, still null |
| `/MediaBox 9 0 R` without object 9 | Pass | No fix, rewritten as null |
| `/MediaBox [0 0 42]` | Pass | No fix, still three numbers |
| `/MediaBox [0 0 200 300]` | Pass | Keeps the 200 × 300 pt sheet |

The first four return Letter through `Page.MediaBox`. [The check](../../../src/pagecheck.ts)
uses key presence, so a present but unusable value can pass (`67xj`).
Compare [null entries over a usable inherited box](2026-12-19-page-layout-and-output.md#null-page-boundaries)
separately. On the [order form](2026-12-30-field-creation.md), delete
the first leaf's media box on a test copy. One repair refreshed the
page handles and all six fields survived a save and reopen.

## Keep the failure paths separate

Use a well-formed file to [isolate a resource refusal](2026-12-30-resource-limits.md#check-the-first-refusal).
The same `ResourceLimitError` must reach the caller during recovery.

- [Preflight](../../../test/source-preflight.test.ts) examines the original
  structure. Recovery can discard revision history. An unreadable chain gives
  an empty `Revisions` array. A readable chain can survive object-level repairs.
  Check [signature evidence](2026-12-30-signature-forensics.md) on the received bytes.
- On the readable-xref path, `object-parse-failure` takes priority over the
  catalog check. After offset retries, [lenient parsing](../../../test/object-parser.test.ts)
  tolerates stray delimiters at dictionary keys and array elements (`lj8t`).
  [The PDFWriter case](../../../test/crypt-filter.test.ts) still reports recovery.
  A malformed value that fails the last attempt remains fatal.
- [Limits](../../../test/limits-parse.test.ts) apply during scanning, member
  expansion and retries. Propagate `ResourceLimitError` before attempting
  another decode. A wholly unreadable container or missing catalog can
  prevent opening.
- Trailer synthesis cannot reconstruct `/ID`. Check [encrypted input and
  output restrictions](2026-12-17-secure-input-trust-and-output.md) before
  attempting a rewrite. A full rewrite can invalidate existing signatures.
