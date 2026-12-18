# C# bookmark XML fixtures

See the [C# bookmark exchange guide](../../../README.md#exchange-bookmarks-with-csharp)
for the loss policy. Run `npm test -- test/csharp-bookmark-xml.test.ts`
to check the [TypeScript reader and writer](../../csharp-bookmark-xml.test.ts)
against both files. Preserve the byte encoding when copying the fixtures.
The [Java fixtures](../java-bookmarks/PROVENANCE.md) exercise a different
XML dialect. The [C++ fixtures](../cpp-bookmarks/PROVENANCE.md) also use
a singular root. On their `actions.xml` the C# reader accepts `ISO8859-1`
and reports four losses across two titles. Only the C++ profile restores
the style flags, named destination and URI action together.

The XML files are unedited Windows exports from
[Aspose.PDF-FOSS-for-.NET at f2031d86](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-.NET/blob/f2031d86385754816d35804717d2e02a6e1ecbd6/src/Facades/PdfBookmarkEditor.cs#L269-L320)
on .NET 9. Both use ISO-8859-1 with CRLF line endings. The test suite reads
the files directly and needs no .NET installation.

To reproduce the inputs, create three blank pages and use the outlines in
`test/csharp-bookmark-xml.test.ts`. Save each PDF, bind it with
`PdfBookmarkEditor.BindPdf`, then call `ExportBookmarksToXML`.

- `tree.xml` covers ten titles across three levels. The second Repeat uses a
  local GoTo action to the FitR rectangle. The other page targets use direct
  destinations. The root title includes a literal Latin-1 é, escaped markup,
  and numeric references for 章 and 📖.
- `actions.xml` starts with a URI action for `https://example.org/` and a
  named destination `intro` for page 2 Fit. The final two entries use XYZ
  and FitH with unspecified coordinates. The XML keeps only the URI label,
  the resolved page number, and zeroes for the omitted coordinates.

## Reverse check

We imported the TypeScript export of the tree and the original `tree.xml`
separately into empty three-page PDFs with `ImportBookmarksWithXML`. After
`Save`, rebinding the saved PDF and exporting again, both .NET results
had SHA-256 `2d1e00792ba1cf9887bfecb6fac774cb30283debf07bfa219b8d6f44e9fe9ffc`.

The pinned .NET importer ignores `Open` and reads the fit name as the first
coordinate in `ParseLegacyDestination`. For example, it re-exports
`3 XYZ -5.5 720 1.25` as `3 XYZ 0 -5.5 720` and changes the FitR target to
XYZ. The TypeScript tests check the original exported attributes, including
the open parent and all eight destination views.
