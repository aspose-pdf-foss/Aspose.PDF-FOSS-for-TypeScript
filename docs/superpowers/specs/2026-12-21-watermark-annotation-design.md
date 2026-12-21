# Watermark annotations (r9r0.7)

A watermark stored in a page's annotation list needs a stable identity.
Dispatch `/Subtype /Watermark` to a live `WatermarkAnnotation` over the
existing dictionary. Keep unknown entries, `/FixedPrint` and supplied
appearances through base property edits. Leave imported marks with no
usable artwork in place when flattening.

`Page.AddWatermarkAnnotation` requires a rectangle and one source of
artwork. Text uses a centered, unframed Helvetica Bold label. Reject
unrepresentable input before writing. Image bytes use the existing
image appearance builder. Only the normal Form appearance determines
what gets painted. The optional description remains independent.

Use the existing page and per-object flatteners. Keep stamp names,
page-content watermark placement and artifact removal independent.
The initial API preserves fixed-print settings without interpreting them.
