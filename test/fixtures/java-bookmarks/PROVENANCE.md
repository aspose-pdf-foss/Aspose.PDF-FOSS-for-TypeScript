# Java bookmark XML fixtures

The plural `<Bookmarks>` root distinguishes these inputs from the nested
C# and C++ title trees. Run the [interchange checks](../../../docs/superpowers/notes/2026-12-18-bookmark-interchange.md)
when changing shared outline projection or append logic. The
[Java verification guide](../../../docs/superpowers/notes/2026-12-19-interactive-actions-and-stamps.md#java-bookmark-xml)
describes the expected append order and loss paths.
The [attachment selector check](../../../docs/superpowers/notes/2026-12-19-interactive-actions-and-stamps.md#compare-attachment-names-and-positions)
builds two PDF bookmarks in memory to show what the page numbers in
these XML files cannot express.
For a second in-memory comparison, [export three siblings named Open](../../../docs/superpowers/notes/2026-12-19-interactive-actions-and-stamps.md#check-a-review-menu-after-stamp-removal).
The TypeScript exporter distinguishes their actions by sibling path.
The resulting headings exercise the same page-zero convention as
`java-export.xml`. This check uses no additional Java output.

These fixtures were generated with Oracle JDK 26 (build 26+35-2893) and the
public Aspose.PDF FOSS for Java library at commit
`5a4ae8799fc54ff904429d01aa0f923c940f55ac`. The two Java methods exercised
are `PdfBookmarkEditor.exportBookmarksToXML` and
`PdfBookmarkEditor.importBookmarksWithXML`. [Pinned Java implementation](https://github.com/aspose-pdf-foss/Aspose.PDF-FOSS-for-Java/blob/5a4ae8799fc54ff904429d01aa0f923c940f55ac/src/main/java/org/aspose/pdf/facades/PdfBookmarkEditor.java)

- `java-export.xml` is the unedited Java export of a three-page document. It
  has two roots, repeated titles at different depths, and two headings with
  page number zero. The first title contains all five XML escapes and two
  non-ASCII characters.
- `java-import.tsv` records what Java observed after importing those exact
  XML bytes into another three-page document with one existing bookmark.
  The columns are the 1-based outline path, decoded title, destination returned
  by Java, and expansion state for a parent. Java returns `NaN` for the
  unspecified left and top coordinates and `0.0` for zoom. The TypeScript
  export test compares its output to the XML consumed by this Java run. A
  second Java import used live TypeScript output. Its XML SHA-256 was
  `a894a0925ed08d6a91320146f39b05c9a7a0e69983543c878a6861e211e0c4eb`
  and its Java report SHA-256 was
  `d0b6a51867ba406bfb9a349e76a3e45cd5242d78601c9adf40c881e0506818c0`.
- `java-actions.xml` is Java's export of a local GoTo action and a URI action.
  The text after each `@` is a Java object identity hash and can vary when
  regenerated. The Java export contains the GoTo page number and omits the URI
  value.

The Vitest checks read committed files and run offline. To regenerate from
the TypeScript repository root on a POSIX shell, set `JAVA_REPO` to a clean
checkout of the pinned Java commit and run the following commands.

```sh
test "$(git -C "$JAVA_REPO" rev-parse HEAD)" = 5a4ae8799fc54ff904429d01aa0f923c940f55ac || exit 1
build_dir=$(mktemp -d)
fixtures=test/fixtures/java-bookmarks
find "$JAVA_REPO/src/main/java" -name '*.java' -print | sed 's/.*/"&"/' > "$build_dir/sources.txt"
javac --release 11 -encoding UTF-8 -d "$build_dir" @"$build_dir/sources.txt"
javac --release 11 -encoding UTF-8 -cp "$build_dir" -d "$build_dir" "$fixtures/BookmarkOracle.java"
java -cp "$build_dir" BookmarkOracle export "$fixtures/java-export.xml"
java -cp "$build_dir" BookmarkOracle import "$fixtures/java-export.xml" "$fixtures/java-import.tsv"
java -cp "$build_dir" BookmarkOracle export-actions "$fixtures/java-actions.xml"
```
