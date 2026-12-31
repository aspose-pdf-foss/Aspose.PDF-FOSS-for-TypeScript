# Incremental-Save Goldens — Provenance

The [incremental save checks](../../../docs/superpowers/notes/2026-12-18-incremental-save.md) use
a clean control and three appends checked by qpdf. Compare the object
offsets and generations in the reports with the original file. A separate
encrypted pair checks a standalone rewrite with the original credentials.
Use the [encrypted append tests](../../save-incremental.test.ts) for incremental encryption.

## Producer

| | |
|---|---|
| Generator | `scripts/gen-qpdf-goldens.ts` (not run by `npm test`) |
| Verdict from | qpdf 12.3.2 |
| Runner | tsx 4.23.13 |
| Node | v24.16.0 |
| OS | Windows 11 Pro, 10.0.26200 |
| Date | 2026-09-03 |
| Issue | `rxzx` |

Unlike the browser goldens, the tool here is an **external binary rather than an
npm package**, so there is nothing to `npm i --no-save`. qpdf must be on PATH.

```bash
qpdf --version
npx tsx scripts/gen-qpdf-goldens.ts
```

The generator **refuses to write anything** for a fixture qpdf does not call
clean — a golden that freezes a defect is worse than no golden, which is the
rule `scripts/gen-svg-goldens.ts` already follows for engine disagreement.

## Fixtures

| Fixture | Bytes | SHA-256 |
|---|---|---|
| `base.pdf` | 834 | `dd8d74393f2fe6df4f8756527e2f2dc788b0f59264ab62892b393be1bc871d39` |
| `one-edit.pdf` | 1089 | `187d3c731dd4cd693823922c639b97e289b7512329e37a26646380e94bff41fd` |
| `freed-object.pdf` | 1032 | `c837b00500262907cba3bbc8a413ecaf1bd18b41180a25307176e83bfe22bfaa` |
| `classic-onto-xref-stream.pdf` | 903 | `6c726ef895d316ce836d3f7afd0906a3800d128e3986d35f2d633b65bb9f0397` |
| `encrypted-preserved.pdf` | 941 | `9ece7bf3dece3c47146befe1e4cd208ff4e150d4be3a0a47772356f6a805f1db` |

One fixture is an INPUT rather than an output: `encrypted-base.pdf` is the
encrypted document `encrypted-preserved.pdf` is produced FROM. It is committed
because `buildEncryptedPdf` generates a random `/ID` per call and `/ID[0]` is
hashed into the R<=4 file key, so a built base would differ every run and
byte-identity could not be a fence at all.

Each generated output has a `.txt` report with qpdf's `--check` and
`--show-xref` results. The [fixture tests](../../qpdf-goldens.test.ts)
check the clean verdict and the presence of object 6 and absence of object
5 in the freed case. They compare the PDF bytes against the generated
files. The full reports remain available for inspection.

## What each fixture covers

| Fixture | Covers |
|---|---|
| `base` | The control — an unmodified classic file, so a qpdf complaint about an appended file cannot be blamed on the base. |
| `one-edit` | One replaced object appended: the ordinary shape. |
| `freed-object` | The appended `f` row hides object 5. Object 2 moves to offset 834. Object 6 keeps its old offset. The [native reader tests](../../xref-free-entries.test.ts) exercise both table and stream free entries and compare the reopened fixture with qpdf. |
| `encrypted-preserved` | A standalone `Document.Open(base).Save()` preserves password encryption. qpdf reports `R = 3`, `P = -44` and matches the empty password against both `/O` and `/U`. |
| `classic-onto-xref-stream` | qpdf reads a classic appended table whose `/Prev` points to the original cross-reference stream. |

For the public `Save` path, [compare classic and compressed bases](../../../docs/superpowers/notes/2026-12-18-incremental-save.md#compare-two-saves-with-two-appends).
Those measurements use a fresh Letter document. They are separate
from the committed qpdf comparisons here.

## How the fence works

`test/qpdf-goldens.test.ts` rebuilds each fixture from
`test/helpers/qpdf-fixtures.ts` and asserts **byte-identity** with the committed
file. It runs no qpdf, so CI needs nothing installed. The generator and the test
build from that one shared list, which is what makes a golden mean anything: the
bytes the test compares are provably the bytes qpdf was shown.

The fence is therefore indirect. A change to the incremental writer reddens
these, and that is the signal to re-run the generator and let qpdf pass
judgement again — **not** to refresh a snapshot. Measured: adding a single space
to the appended trailer reddens the three appended fixtures and correctly leaves
`base` green.

Output is deterministic, which is what makes byte-identity a sound fence rather
than a flake — verified by generating each shape twice and comparing digests.

## Limits of these fixtures

- **`qpdf --check` reports no *syntax* errors. It does not say the revision
  structure means what we intended.** A file can be perfectly well-formed and
  still carry the wrong delta. The anchor for meaning is
  `test/sign-incremental-survival.test.ts`, whose digest is over bytes: it
  verifies an earlier signature still validates over its own `/ByteRange` after
  an incremental edit.
- **One tool, no second to arbitrate.** The browser goldens cross-check Chrome
  against resvg; there is no second PDF checker here, so a qpdf quirk would be
  frozen rather than caught.
- **Password encryption.** These files cover a standalone password-encrypted
  rewrite. See [protected document verification](../../../docs/superpowers/notes/2026-12-16-protected-document-interoperability.md)
  for certificate-based credentials.
- **No compressed appended section.** `Save({ incremental: true })` refuses
  `compressed`, so the appended section is always a classic table; only the
  *base* is compressed, in `classic-onto-xref-stream`.
- **Small synthetic bases.** These are `buildClassicPdf` outputs, not files from
  a third-party producer. They exercise our writer against an external reader,
  which is the point — but they are not evidence about reading files we did not
  write. `test/fixtures/corrupt/` is where that lives.
