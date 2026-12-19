# Path-drawn figure regions

> `6q7v.1` reached main at `74e5775a`. See [region detection](../notes/2026-12-19-reflow-figures.md#region-detection)
> for tagged bounds and bounded path inference.

Editable exports need the page and bounds of a plot before they can render its crop. A shared internal detector will return rectangles in PDF page coordinates, preserving the source tag when present. A figure's declared layout box takes precedence over measured ink. Pages without structure use conservatively grouped painted paths. The path walker retains Bézier controls and placement matrices, including those of nested forms.

The detector must keep separate plots separate and leave prose with borders or rules as text. It will discard inferred results for an entire page when its work budget is exceeded. Rotation into display coordinates and rendering are the crop consumer's responsibility in `6q7v.2`.
