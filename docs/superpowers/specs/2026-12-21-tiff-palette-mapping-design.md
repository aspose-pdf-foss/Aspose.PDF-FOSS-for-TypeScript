# Indexed TIFF rendering (beup.2)

Expose `indexed4` and `indexed8` in the shared image modes. Require TIFF
and an opaque background. Reject fax compression, bilevel dithering and
incompatible mapper options before rendering. Keep the existing defaults.

Convert a rendered canvas to top-down RGB bytes. Quantize each page
independently to at most 16 or 256 colors. Preserve exact colors when
they fit and reuse the existing deterministic median-cut algorithm for
larger inputs. Send one unpacked index per pixel to the TIFF writer.

A synchronous `TiffPaletteMapper` can replace the quantizer. Supply the
one-based source page, actual dimensions, RGB bytes and color limit.
Require the same dimensions, RGB triples and valid zero-based indices.
Validate immediately, then copy both arrays before a later render or
callback can reuse them. Propagate exceptions from the mapper.
