# Indexed TIFF implementation plan (beup.1)

Record existing raw output for the four original frame kinds and six
compression choices. Exercise the new frame shape against hand-calculated
row bytes and color planes, malformed palettes, index errors, incompatible
fax encodings and a mixed page sequence.

Separate input length from output stride in the writer. Pack one strip
at a time and emit the color table through the IFD external value writer.
Keep the existing compression and alignment paths.

Read odd-width, multi-strip images with the TypeScript decoder and the
independent Java ImageIO helper. Verify every palette channel and pixel
in two-page files. Compare the earlier samples byte for byte and run the
README checks, typecheck and full test suite on main.
