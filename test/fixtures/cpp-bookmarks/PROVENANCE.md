# C++ bookmark XML fixtures

Both files are unedited `PdfBookmarkEditor.ExportBookmarksToXML` outputs from
[Aspose.PDF-FOSS-for-Cpp at db3c09f3](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Cpp/blob/db3c09f3f4226369d2d5bf5f355a50a4e17b4402/src/public/pdf_bookmark_editor.cpp#L165-L182)
on Windows. Run `npm test -- test/cpp-bookmark-xml.test.ts test/csharp-bookmark-xml.test.ts`
without a C++ build. See the [interchange checks](../../../docs/superpowers/notes/2026-12-18-bookmark-interchange.md)
for the expected loss paths and HTML links. Pass these files as original
bytes when testing the encoding declaration.

- For `actions.xml`, create a one-page PDF with TypeScript, name page 1
  `intro`, and add a bold italic `Styled` bookmark targeting that name and a
  `Link` bookmark pointing to `https://example.org/`. Open the PDF in C++ and
  export. This is the original 16 December 2026 roadmap sample.
- For `unicode.xml`, bind an empty C++ document, call `ImportBookmarksWithXML`
  on the UTF-8 input below and export directly. The title uses decimal
  references for é, 章 and 📖. Both attributes retain the literal UTF-8 bytes
  `C3 A9` for é despite the `ISO8859-1` declaration. The C# importer reports
  the target attributes as losses. The [C++ profile](../../../README.md#exchange-bookmarks-with-cpp)
  accepts the UTF-8 bytes and writes ASCII references for the return trip.

```xml
<Bookmark><Title Named="café" Action="GoTo">Café 章 📖<Title URI="https://example.org/café" Action="URI">Link</Title></Title></Bookmark>
```

Opening a TypeScript PDF with these Unicode outlines in the same C++ build
gave a different result. The exported attributes began with `FE FF` and
contained `&#0;` from the UTF-16BE strings. That reference is invalid in XML
and the reader rejects it even when losses are allowed.

## Reproduction

Save the one-line XML above as `input.xml` without a BOM or final newline.
With the C++ library built as `pdf.lib` and its include directories on
`INCLUDE`, compile the following `probe.cpp` with
`cl /std:c++20 /utf-8 /EHsc /MD probe.cpp pdf.lib` and run `.\probe.exe`.

```cpp
#include <aspose/pdf/document.hpp>
#include <aspose/pdf/facades/pdf_bookmark_editor.hpp>
#include <string>
int main() {
  using namespace Aspose::Pdf;
  Document pdf{std::string("outline.pdf")};
  Facades::PdfBookmarkEditor{pdf}.ExportBookmarksToXML("actions.xml");
  Document empty;
  Facades::PdfBookmarkEditor editor{empty};
  editor.ImportBookmarksWithXML("input.xml");
  editor.ExportBookmarksToXML("unicode.xml");
}
```

| File | SHA-256 of the original probe file |
|---|---|
| `outline.pdf` | `7e3dfeed579aed3bef838f519bff222fc0f95ea9282663291cd6f74012820601` |
| `actions.xml` | `c242cd4d4cd4059400e50a8ef698834dbf03dc8b5407f32511ee7d925f98db1a` |
| `input.xml` | `6840eebc4d92bbbb449f370c338fd548df8dc5a33c7af0971657e617601381da` |
| `unicode.xml` | `ea8001cac3cd844eeeea108b0f3e8a757b2cbcb279f63574d04f7dc5c5d93f6e` |

## Reverse check on 18 December 2026

For each fixture, import into a fresh TypeScript PDF with one page and
named destinations `intro` and `café` on that page. Write the result of
`ExportCppBookmarkXml()` as `return.xml`. Save a separate copy of the
one-page document without outlines as `base.pdf`. Run the following in
the C++ probe in place of its two exports.

```cpp
Document target{std::string("base.pdf")};
Facades::PdfBookmarkEditor exchange{target};
exchange.ImportBookmarksWithXML("return.xml");
exchange.ExportBookmarksToXML("after.xml");
target.Save("after.pdf");
```

In TypeScript, reopen `after.pdf` and separately import `after.xml` into
`base.pdf`. Both paths regenerated `return.xml` exactly with no losses.

- The two styled and linked bookmarks reproduced `actions.xml` byte for byte.
- For the nested Unicode tree, `return.xml` had SHA-256
  `1aae3242e91f2aabdb399cfa1f9828ee2993c563638f036a90b829ed4452ce73`.
  The two é characters in attributes were `&#233;`. C++ regenerated the
  original `unicode.xml` with literal UTF-8 bytes. Both targets survived.
- A third case used a collapsed bold parent `First` with an italic child
  `Second` targeting `1 XYZ 2 15 1.75`. Both XML files had SHA-256
  `6e09f2fe56dbf2c0b36d72c60f4b668aefe868c096bde6f7cf6ab52b07fc0761`.

With the original `outline.pdf`, importing
`<Bookmark><Title>First</Title><Title></Bookmark>` threw in C++ and the
before and after XML both matched `actions.xml`. C++ has no strict loss
mode. It kept an unresolved `Named="missing"` and chose `Page="1 Fit"`
when the same title also had `Named="intro"`. TypeScript reports both
cases and leaves the PDF unchanged by default. The tests compare the
saved bytes before and after each rejected import.
