# AutoTag semantic inference

> `blmd.1` classifies contents entries, notes and formulas before list inference.
> [Compare formula text and XML](../notes/2026-12-18-accessible-structure.md#compare-the-transcription-with-the-xml)
> and [check marked-content ownership](../notes/2026-12-18-accessible-structure.md#check-ownership-and-order) after reopening.

Keep automatic font ranking as the default. Offer bookmark-title matching on the destination page, with bookmark depth determining heading level, and caller-defined descending font-size thresholds. Use existing list-marker and indentation rules to recognize lists in reading order and attach links to their item text. Keep ambiguous prose readable.

Repeated furniture and watermarks are opt-in. Reuse the document's recurrence detector, restrict running headers and footers to the margins, and require positive watermark evidence for central content. Preserve the ink and avoid assigning one draw to competing structure elements.

Verify structural roles, marked content, link ownership, false positives and reading order after saving and reopening a representative corpus.

## Verification for 4qhc.4

[Compare five runs on fresh input](../notes/2026-11-24-autotag-inference-verification.md#compare-the-order-book). Count headings, list containers, artifacts and new annotation owners separately.

With `headingStrategy: 'thresholds'`, compare the dominant point size
against one to six positive, strictly descending minima. The cutoff is
inclusive and blocks longer than two lines are excluded. `lists` defaults
to true. Marginal `furniture` and the `watermark` predicate are independent
opt-ins. A recurring candidate needs at least two pages and at least half
of the document.

[Compare heading, list and furniture decisions](../notes/2026-11-24-autotag-inference-verification.md#check-inferred-roles).
