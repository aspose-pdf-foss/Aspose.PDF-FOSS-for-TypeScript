# Persistent content stamps (n4mi.3)

Callers can identify an individual text, image, or page placement with a nonempty string or safe integer. Each identified placement occupies its own page content stream. Its dictionary records the identifier and kind. Graphics-state isolation stays outside the removable stream.

`GetContentStamps()` reads identified placements in paint order. `RemoveContentStamps(id)` detaches every matching placement from that page and returns the count. The page keeps its other stream references and resources. Tagged placements release their own marked-content references.
