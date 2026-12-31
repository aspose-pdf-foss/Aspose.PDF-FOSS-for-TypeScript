# Labeled contact sheet implementation plan

> Run [the two-page example](../../../README.md#make-a-contact-sheet) for `kcap.2`.
> [Check both copies of page 2](../notes/2026-12-18-page-rendering.md#measure-a-contact-sheet) and the exact canvas limit.

`Document.ToContactSheet(options?)` returns one RGB PNG. The options select
ordered one-based pages, the column count, the longest thumbnail edge and a
margin used around and between tiles. Each caption uses the original PDF label
or the physical page number.

1. Run `test/contact-sheet.test.ts` against the original API and observe that the
   method is missing. The tests decode the output to check reordered and repeated
   pages, label ink, margins and a rotated page with an offset CropBox.
2. Share thumbnail fitting with the current renderer. In `src/contactsheet.ts`,
   check the whole grid against `maxCanvasPixels` and compose one fitted thumbnail
   and a bounded caption at a time. Test the exact limit and one pixel below it.
3. Export `ContactSheetOptions`, document the method and run the focused tests.
   Run both repository quality gates on main before closing `kcap.2`.
