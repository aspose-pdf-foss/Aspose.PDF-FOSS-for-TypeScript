# Indexed TIFF frames (beup.1)

Extend the public raw frame type with an indexed variant. Use one byte
per index for both depths so callers can supply the indices returned by
`quantize`. A frame owns its RGB palette and output depth. Validate
dimensions, sample length, color count and each index before writing.
Padding a short palette never makes extra indices valid.

Pack 4-bit indices high nibble first into a strip-sized buffer. End each
odd row with a zero low nibble. Reuse 8-bit input directly. Compute strip
boundaries from encoded row bytes before compression. Emit one sample per
pixel and photometric value 3. In tag 320 expand RGB triples into three
planes of 16 or 256 unsigned SHORTs. Replicate each channel byte into both
halves of its SHORT.

Keep the existing directory chain and compression choice per file.
Both fax encodings continue to require bilevel samples. Page rendering
options and custom palette mapping are tracked in beup.2.
