# Redaction coverage after a full save

Epic `cid0` covered three ways a redacted PDF could still expose content
or lose information from an untouched copy. The [redaction guide](../../../README.md#redact-content)
describes the public methods. These checks use small, controlled fixtures.
A passing result applies to those fixtures. Other occurrences, attachments
and metadata in a particular file need separate review.

## Accessibility text

In [the semantic tests](../../../test/redact-semantics.test.ts) (`cid0.1`,
`fda29eff`), the rectangle `[49, 99, 55, 113]` removes the first glyph of
`abc`. After saving and reopening, `bc` remains. The test decodes content
operands and inspects dictionaries and indirect strings. It finds none of
the original `private-` strings. The public owner survives in both the
saved objects and Markdown.

Partial edits clear `/ActualText`, `/Alt` and `/E` on enclosing marks,
their structure owners and ancestors. Verify that other uses of shared
named properties keep their attributes and that inherited resources do
not leave an unused private description reachable. See also the
[inherited Form](../../../test/redact-inherited-form.test.ts) and
[shared resource](../../../test/shared-resources-edit.test.ts) tests.
`scrubMetadata` controls document Info and catalog XMP separately.

## Vector artwork

The [path tests](../../../test/redact-paths.test.ts) (`cid0.2`, `6a57a4a9`)
construct a transformed rectangle in one stream and fill it in the next.
Cutting `[75, 40, 105, 50]` leaves two red pieces with page-space bounds
`[80, 20, 100, 40]` and `[80, 50, 100, 80]`. The original rectangle and
its `diagram` description disappear from the decoded content.

For a reused stroked Form, the test removes the black marker from a
reopened test copy and compares every rendered pixel with separately
authored artwork. A stroke left intact beneath the marker would fail
that comparison. A crossing cubic and a partial stroke with incompatible
opacity must raise `UnsupportedFeatureError` before publishing the edit.
See [supported geometry](../../../README.md#vector-artwork).

## Repeated tagged Forms

The [structure tests](../../../test/redact-form-structure.test.ts)
(`cid0.3`, `fb319911`) edit either draw on one page and across two pages.
After a full save, the edited owner reads `isible`, the untouched owner
still reads `visible` and both upper labels remain. The tests compare the
untouched region or page pixel for pixel with the original.

Each Form has its own `/StructParents` key. For each marked-content ID,
follow the parent-tree entry to its owner. Check `/Stm` and any `/StmOwn`
against the invoked stream and resolve `/Pg` through the reference or its
ancestors. Verify reading order again after editing the other placement.

- [Draw copies](../../../test/redact-form-draw-copies.test.ts) and
  [placements](../../../test/redact-form-placements.test.ts) cover aliases,
  nested draws and the limits of object-level tagging.
- [Tree ownership](../../../test/redact-form-tree.test.ts) covers sparse
  arrays, siblings and shared descriptions. Ambiguous ownership must leave
  the original intact.
- [Structure lookup](../../../test/struct-form-stream.test.ts) checks how
  readers resolve marked content in a Form stream.

## Reproduce the checks

Run from the repository root with the development dependencies installed.
The focused run on 2026-12-16 passed 252 tests in 24 files, including
[save selection](../../../test/sign-incremental-survival.test.ts) and
[README API coverage](../../../test/readme-api.test.ts).

```sh
npm test -- test/redact test/imageredact.test.ts test/struct-form-stream.test.ts test/shared-resources-edit.test.ts test/sign-incremental-survival.test.ts test/readme-api.test.ts
```

The four [README examples](../../../README.md#redact-by-rectangle-or-text)
also compiled against the local TypeScript API. The review copy retained
`PRIVATE`. Both direct text redaction and applying the saved marks removed
it, kept `Public` and cleared the test title with `scrubMetadata: true`.
Each reopened output contained one revision and no pending marks.

### Independent page check

This optional Python check uses pypdf 6.21.4, pypdfium2 5.13.0 and Pillow.
Run it from the repository root. Node writes the saved PDF to memory.
pypdf checks the decoded operators and PDFium samples the two surviving
pieces and the marker. The observed RGB samples were red, black and red.

```python
from io import BytesIO
from subprocess import check_output
from pypdf import PdfReader
import pypdfium2 as pdfium

source = """
import { Document } from './src/index.ts';
import { buildMultiStreamPage } from './test/helpers/build-edit-pdf.ts';
const input = buildMultiStreamPage([
  'q 0 2 -1 0 100 20 cm 1 0 0 rg /Span << /ActualText (diagram) >> BDC 0 0 30 20 re',
  'f EMC Q',
]);
const doc = Document.Open(input);
doc.Pages[0].Redact([[75, 40, 105, 50]]);
process.stdout.write(doc.Save({ incremental: false }));
"""
data = check_output(["node", "--import", "tsx", "--input-type=module", "-e", source])
page = PdfReader(BytesIO(data)).pages[0]
ops = page.get_contents()
assert b"diagram" not in ops.get_data()
assert all(op != b"re" or args != [0, 0, 30, 20] for args, op in ops.operations)
assert all("/ActualText" not in args[-1] for args, op in ops.operations if op == b"BDC")
pdf = pdfium.PdfDocument(data)
image = pdf[0].render(scale=1).to_pil().convert("RGB")
samples = [image.getpixel((90, image.height - y)) for y in (30, 45, 70)]
assert samples == [(255, 0, 0), (0, 0, 0), (255, 0, 0)]
pdf.close()
print(samples)
```
