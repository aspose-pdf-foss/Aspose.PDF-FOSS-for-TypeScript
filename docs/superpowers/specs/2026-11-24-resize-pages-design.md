# Coordinated page resize

> `o2vl.2` added [displayed dimensions and mixed margins](../../../README.md#mix-fixed-and-percentage-page-margins).
> The original `ResizePages` still takes a box in unrotated PDF coordinates.

`doc.ResizePages(pages, box)` fits each selected page's effective CropBox to a single target rectangle in PDF default user space. Page numbers are one-based. A repeated number selects the same page once. The page keeps its rotation. MediaBox and CropBox become the target box. Content and interactive geometry follow the same scale and translation. Existing single-page Resize and Scale calls keep their contracts.

## Approaches

A page-level option could align annotations on one page. Incoming links and shared destinations require a document-wide operation, and a loop over pages could partially apply a batch. The approved document-level API validates the entire selection and prepares every edit before writing any object.

Plan annotation geometry from the page that owns it and destination coordinates from the page they target. Cover rectangles, quadpoints, vertices, line endpoints, free-text callouts and ink strokes. Keep appearance streams in their own local coordinates. Preserve the zoom and null operands of an explicit destination. Update each distinct local destination array once, including one shared by a link, bookmark and named destination.

Use the existing geometry tests to guard Page.Resize defaults. Exercise different crops, rotation, incoming links and invalid geometry through Document.ResizePages, including save and reopen.

## Verification for 4qhc.1

[Check a FitR view and FreeText insets](../notes/2026-11-24-review-prepress-verification.md#inspect-a-resized-proof) with different horizontal and vertical scales.

Map inset differences as distances. Scale a line leader perpendicular
to its line and keep its sign. For unequal axis scales, a line with
coincident ends has no defined normal (`m04r`). See the [reproduction](../notes/2026-11-24-review-prepress-verification.md#repeat-the-proof).
Retain explicit print boxes and local appearance coordinates. An empty
selection with a valid box has no effect.

[Check incoming targets and signed line leaders](../notes/2026-12-19-composition-and-navigation.md#follow-a-link-across-a-resize).
