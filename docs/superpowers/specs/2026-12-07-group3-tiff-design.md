# Group 3 bilevel TIFF export

> [Compression options and tag values](../../../README.md#choose-tiff-compression)
> apply to page, document and raw frame encoding. See [the independent pixel checks](../notes/2026-12-18-raster-output.md#verify-tiff-compression)
> for `cb4g.1` and `cb4g.2`. To test the three encodings on identical
> input, [use two nine-pixel rows](../notes/2026-12-18-raster-output.md#compare-a-nine-pixel-frame).
> [Check page order across differently sized frames](../notes/2026-12-18-raster-output.md#verify-selected-frame-order)
> for synchronous and asynchronous document export (`hkyg`).
> [Compare visible pixels across padding changes](../notes/2026-12-18-raster-output.md#check-row-padding).
> Group 3 encodes exactly the declared width. For RGB and gray, check
> [when rendering occurs before a mode error](../notes/2026-12-18-raster-output.md#check-when-fax-options-are-rejected) (`dbio`).

The approved profile for `cb4g.2` is one-dimensional CCITT T.4. Callers select `compression: 'g3'` on a packed bilevel frame or combine it with `mode: 'bilevel'` on page and document exports. Thresholding and dithering belong to the existing rendering options.

Write compression tag 3 and T4Options 0. Start each scanline with an EOL and encode alternating white and black runs using the existing fax code tables. Each strip starts independently. Java ImageIO checks the tags, pixel polarity and scanlines on odd-width, multi-strip output. The selected profile uses the one-dimensional option described in [RFC 3949](https://www.rfc-editor.org/rfc/rfc3949.html#section-3.4).
