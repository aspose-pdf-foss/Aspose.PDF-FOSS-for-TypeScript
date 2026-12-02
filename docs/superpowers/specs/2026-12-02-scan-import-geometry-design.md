# Physical scan geometry on image import

`Document.AddImagePages` and its async counterpart accept two independent options. With `dpi: 'metadata'`, size each frame from its horizontal and vertical source resolution. Use 72 DPI on each axis lacking a usable absolute density. A numeric DPI applies equally to both axes. With no DPI option, both axes use 72.

Read the selected TIFF frame's resolution, JPEG EXIF or JFIF density, PNG pHYs and BMP pixels per metre. For a JPEG, prefer a valid EXIF value on each axis, then the corresponding JFIF value. Respect physical units and ignore unitless density ratios.

`honorExifOrientation: true` applies JPEG EXIF orientations 1–8 to the PDF placement. The default orientation is 1. Orientations 5–8 exchange the physical page dimensions after density conversion. Store the source JPEG bytes and apply the transform when drawing, so mirroring and rotation require no re-encoding. Existing pages with explicitly positioned images use their caller's rectangle.
