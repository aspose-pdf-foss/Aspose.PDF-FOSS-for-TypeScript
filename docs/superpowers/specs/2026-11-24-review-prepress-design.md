# Review annotations and page-information marks

Drawing annotations support dash styles and patterns. A line's signed leader length controls which side the leaders appear on, and the appearance bounds include its leaders and endings. FreeText supports standard and embedded fonts, interior insets and cloudy borders. Link highlighting and border edits preserve the target and any existing appearance.

Page-information marks combine the caller's label, page number and optional timestamp. Use the existing mark placement modes and validate every selected page before adding the first mark. Keep the four existing mark kinds as the default selection.

## Verification for 4qhc.5

[Check the resized proof](../notes/2026-11-24-review-prepress-verification.md#inspect-a-resized-proof) after the page label expands the crop. Inspect the original trim and the tagged annotation owners.

Use `borderStyle: 'dashed'` and `dashPattern` on drawing annotations.
A link uses `border` and `highlight`. Preserve its action and appearance
on a style change. A `pageInformation` mark is opt-in. The timestamp is
a `Date` serialized in UTC when supplied. Replacing the caption updates
the normal appearance and retains alternate states.

[Reproduce the review and prepress proof](../notes/2026-11-24-review-prepress-verification.md#repeat-the-proof).
