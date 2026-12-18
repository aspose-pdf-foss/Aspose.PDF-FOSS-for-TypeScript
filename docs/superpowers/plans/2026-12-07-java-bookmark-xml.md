# Java bookmark XML implementation plan

> `eti2` keeps the Java format separate from the C# and C++ title trees.
> See [shared import checks and format differences](../notes/2026-12-18-bookmark-interchange.md).

Implement n4mi.4 against the [approved design](../specs/2026-12-07-java-bookmark-xml-design.md). Use ESM with NodeNext imports and zero runtime dependencies.

1. Generate a nested bookmark fixture with the pinned Java library. Compare TypeScript exports with independently read Java results and test importing the Java export.
2. Test import through `Document.ImportJavaBookmarkXml(xml, options?)` before implementing strict XML parsing, page validation, loss reporting and append-only outline linking in `src/bookmarkxmlimport.ts`.
3. Test export through `Document.ExportJavaBookmarkXml(options?)` before implementing projection of raw outline targets and formatting in `src/bookmarkxml.ts`. Check repeated titles, XML escaping, unsupported actions, unresolved destinations and nondefault views.
4. Document both methods and the loss reports. Run focused tests, independent review, typecheck and the full suite before closing the issue.
