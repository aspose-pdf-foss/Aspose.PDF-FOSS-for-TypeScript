# XFDF foreign-producer fixtures

Use the [FDF and XFDF checks](../../../docs/superpowers/notes/2026-12-21-review-consolidation.md#exchange-annotations-in-data-files)
for annotation names, page indices, replies and popup ownership (`73p`).
The sample below isolates [normal appearance transport](../../../README.md#preserve-annotation-artwork-in-xfdf).

## `acrobat-stamp-appearance.xml`

The decoded payload of the `<appearance>` element of a **real Acrobat-produced
XFDF** — `stamp_annotation.xfdf`, attached to
[PDFBOX-4437](https://issues.apache.org/jira/browse/PDFBOX-4437) (attachment
`12955984`), the bug report that taught Apache PDFBox to read this encoding.

Acrobat embeds the COS objects as base64-encoded XML rooted at
`<DICT KEY="AP">`. This file contains the decoded XML.

**Derived, not verbatim.** The original decodes to 289 KB, almost all of it a
scanned floor plan. Two things were changed, and nothing else:

- the three image `<DATA>` bodies are truncated to 8 bytes each;
- their `<INT KEY="Length">` values are set to `8` to match.

The `/N` Form XObject's own 68-byte content stream is kept verbatim, as is every
element, attribute and byte of the surrounding structure — so the file still
exercises the real nesting (`Resources` → `XObject` → stream, and an image with
a nested `SMask` stream) and the real element set (`DICT` `STREAM` `ARRAY` `INT`
`FIXED` `NAME` `BOOL` `DATA`, with `ENCODING="HEX" MODE="RAW"`).

## Verify the stamp

Exercise [COS XML](../../../src/cosxml.ts) through [XFDF import and export](../../../README.md#preserve-annotation-artwork-in-xfdf)
(`yuk`, `v0nv`). The fixture contains **decoded XML**. Run the example
from the repository root so it can read the sample. Base64-encode it
once before adding it to the XFDF envelope.

```ts
import { readFileSync } from 'node:fs';
import { Document } from '@asposefoss/pdf';

const payload = readFileSync('test/fixtures/xfdf/acrobat-stamp-appearance.xml').toString('base64');
const bytes = Buffer.from(
  '<xfdf xmlns="http://ns.adobe.com/xfdf/"><annots>' +
  '<stamp page="0" rect="0,0,512,512"><appearance>' + payload +
  '</appearance></stamp></annots></xfdf>'
);

function importStamp(xfdf: Uint8Array) {
  const doc = Document.New();
  try {
    doc.AddPage();
    const report = doc.ImportXfdf(xfdf, { annotations: true });
    console.log(report.importedAnnots, report.skippedAnnots);
    return Document.Open(doc.Save());
  } finally {
    doc.Close();
  }
}

const source = importStamp(bytes);
const exported = source.ExportXfdf({ annotations: true });
source.Close();
const target = importStamp(exported);
console.log(target.Pages[0].Annotations[0].Dict.has('AP')); // true
target.Close();
```

Expect one `Stamp` on page index 0 and no skips in each report. The
input has no annotation name. Export assigns one, so the second report
includes a `name`. Check `/AP /N` for
`/Subtype /Form`, `/BBox [0 0 512 512]` and `/xobj1 Do` in the 68-byte
body. Follow `/Resources /XObject /xobj1` to the JPEG and its `/SMask`.
The shortened image bodies support a structural check only. They cannot
establish that the floor plan renders correctly.

The [codec tests](../../xfdfannot.test.ts) also cover a synthetic `ASCII`
body, which is already decoded and loses its filter. The fixture's `HEX`
image bytes retain `/DCTDecode`. Malformed hex, the wrong root or a
missing `N` stream makes the appearance unusable. Replace the payload
with `@@@` and compare a stamp with a square. Both import without a skip.
Only the square gets a replacement drawing.

Decode the `<appearance>` in `exported` once. Expect
`<DICT KEY="AP">` with a `<STREAM KEY="N">` child. Each `DATA` element
has `ENCODING="HEX" MODE="RAW"`. In `target`, check the 68-byte drawing and
the following resources under its `/Resources /XObject` dictionary.

| Resource | Filter | Raw bytes in hex |
|---|---|---|
| `/xobj1` | `/DCTDecode` | `ffd8ffe000104a46` |
| `/xobj1 /SMask` | `/FlateDecode` | `789ceddd89bf6ee5` |
| `/xobj2` | `/FlateDecode` | `789ceddd89bf6ee5` |

Keep the simple XFDF stream check separate. Its decoded payload still
starts with `1 0 obj`. FDF stores the nested streams as separate objects.
The synthetic array test exercises this library's `NULL` and hex `STRING`
extensions. The sample provides no evidence of Acrobat support for them.
For a rendering check, the tests also exchange a complete PNG stamp
with a red pixel at alpha 128. After saving and reopening, its centre
on white must be RGB (255, 127, 127).

```sh
npm test -- test/xfdfannot.test.ts test/annotdata.test.ts test/annot-roundtrip.test.ts test/fdfannot.test.ts
```
