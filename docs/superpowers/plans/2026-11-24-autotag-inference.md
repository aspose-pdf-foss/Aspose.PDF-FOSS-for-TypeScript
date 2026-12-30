# AutoTag inference implementation plan

> `4qhc.4` · [Compare heading, list and furniture decisions](../notes/2026-11-24-autotag-inference-verification.md#check-inferred-roles).
> [Compare five runs on fresh input](../notes/2026-11-24-autotag-inference-verification.md#compare-the-order-book). Count headings, list containers, artifacts and new annotation owners separately.

> `blmd.1` classifies contents entries, notes and formulas before list inference.
> [Compare formula text and XML](../notes/2026-12-18-accessible-structure.md#compare-the-transcription-with-the-xml)
> and [check marked-content ownership](../notes/2026-12-18-accessible-structure.md#check-ownership-and-order) after reopening.

1. In autotagheading.ts and an AutoTag heading regression suite, implement the existing font-size strategy, bookmark-title and destination matching, and ordered explicit thresholds. Validate options before document mutation.
2. In autotaglist.ts and a list regression suite, use the document-model marker classifier to build L and LI trees with correct label/body content, nested and continuation lines, and link owners. Exercise shared and split text operators.
3. In autotagfurniture.ts and a furniture regression suite, classify recurring marginal text and explicit watermark matches before marking content. Verify conservative matching, isolated operator ownership and preserved rendering.
4. Integrate the helpers in autotag.ts, exercise combined reading order with tables, links and prose, document options and reports, then run typecheck and the full suite.
