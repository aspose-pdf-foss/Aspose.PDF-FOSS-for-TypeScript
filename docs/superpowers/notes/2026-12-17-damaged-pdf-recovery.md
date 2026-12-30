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

On 17 December 2026 the README example ran on Node.js 24.16.0 with the
[committed fixtures](../../../test/fixtures/corrupt/). Both pristine sources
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

## Keep the failure paths separate

- [Preflight](../../../test/source-preflight.test.ts) examines the original
  structure. Recovery can discard revision history. An unreadable chain gives
  an empty `Revisions` array. A readable chain can survive object-level repairs.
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
