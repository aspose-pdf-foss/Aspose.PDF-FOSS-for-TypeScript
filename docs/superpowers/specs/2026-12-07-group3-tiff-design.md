# Group 3 bilevel TIFF export

> **Current behaviour.** The [TIFF options](../../../README.md#export-selected-pages-to-one-tiff) apply to page, document and raw frame encoding.
> See [raster output verification](../notes/2026-12-18-raster-output.md#run-the-checks) for the Java ImageIO checks.

The approved profile for `cb4g.2` is one-dimensional CCITT T.4. Callers select `compression: 'g3'` on a packed bilevel frame or combine it with `mode: 'bilevel'` on page and document exports. Thresholding and dithering belong to the existing rendering options.

Write compression tag 3 and T4Options 0. Start each scanline with an EOL and encode alternating white and black runs using the existing fax code tables. Each strip starts independently. Java ImageIO checks the tags, pixel polarity and scanlines on odd-width, multi-strip output. The selected profile uses the one-dimensional option described in [RFC 3949](https://www.rfc-editor.org/rfc/rfc3949.html#section-3.4).
