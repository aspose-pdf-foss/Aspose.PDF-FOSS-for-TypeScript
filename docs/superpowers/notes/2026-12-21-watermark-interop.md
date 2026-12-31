# Watermark annotation interoperability (r9r0.7)

Checked on Windows with the local Aspose.PDF-FOSS-for-Cpp checkout at
`db3c09f3f4226369d2d5bf5f355a50a4e17b4402`. A temporary MSVC C++20
executable linked the library sources listed in that project's CMake file.
The TypeScript test suite uses self-contained fixtures and needs no C++ build.

Use the [Watermark example](../../../README.md#add-a-watermark-annotation)
and [round-trip tests](../../../test/watermark-annotation.test.ts) to
compare printed artwork with the annotation description. Keep the
[content stamp checks](2026-12-19-interactive-actions-and-stamps.md#content-stamps)
separate. An imported Watermark without a usable normal appearance
remains attached when `Flatten()` returns `false`.

`AddWatermark` writes page content. Use the [marked scope checks](2026-12-19-interactive-actions-and-stamps.md#remove-one-number-from-the-exhibit)
or [repeated draw checks](2026-12-19-interactive-actions-and-stamps.md#compare-repeated-draws-with-repeated-lines)
for that content. `FindWatermarks` does not search the annotation list.

1. Create a 200 by 150 point TypeScript page. Add a Watermark annotation
   at `[40, 30, 160, 90]` with text `DRAFT`, contents `Review` and a custom
   dictionary entry `/ExtCheck 42`. Save the document.
2. Open it in C++. Cast the first annotation on page one to
   `WatermarkAnnotation&`. The type, rectangle and contents matched.
   Save it again and reopen it in TypeScript. The normal appearance and
   custom entry survived. Flattening yielded the page text `DRAFT`.
   `qpdf --check` reported no syntax or stream encoding errors on either file.
3. In a separate C++ document add a `WatermarkAnnotation` at
   `[10, 20, 150, 100]` with contents `From C++`. TypeScript returned
   a typed handle with that rectangle and description, including after
   another save and reopen. This C++ writer emitted no normal appearance.
