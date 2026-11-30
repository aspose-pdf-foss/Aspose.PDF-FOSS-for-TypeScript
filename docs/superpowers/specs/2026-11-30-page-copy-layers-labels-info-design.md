# Layers, page labels and Info when copying pages

Beads `wfgf.3` covers `ExtractPages`, `Document.Merge`, `Append` and `InsertPages`. In the baseline probe, an optional-content group hid a red rectangle, the page label was `Cover`, and the document had an Info title. After saving and reopening either a repeated extraction or a two-input merge, the rectangle was visible, the layer list was empty, the labels were `1` and `2`, and the title was absent.

## Document Info

Extraction copies the source trailer's Info dictionary into the new document. Standard and custom entries are independent of the source, and a missing dictionary stays absent. A new merge starts without source Info. Append and insert retain the destination's Info, including its absence. Apply this policy to the Info dictionary directly: the high-level metadata setters also write catalog XMP. Copying source XMP packets is outside this issue.

## Optional content

Reuse the source-to-output object mapping created by page import to register the copied groups used by surviving page resources and annotations. This includes references through form XObjects and optional-content membership dictionaries. The output configuration and page content must refer to the same output group objects so a layer can still be toggled after reopening. Repeated copies within an extraction share the source layer; groups from different input documents remain distinct even when their display names match.

Preserve the effective default visibility of each retained group. Verify a hidden mark remains hidden and can be shown by switching its output layer on. On merge, verify two groups with the same name and opposite source visibility still control their own marks. Compare rendered pixels before and after the copy. Exercise the existing tagged-structure behavior with both values of `preserveStructure`.

## Page labels

Carry explicit source labels with their pages through reorder, repetition and insertion. Two pages labeled `Cover` keep that label. Rebuild the label ranges in output order, retaining source prefixes, numbering styles and starting numerals wherever a range continues. For pages with no explicit label scheme, use normal output page numbering. When all inputs lack explicit labels, leave the output without a label tree.

## Approach

Use the importer for layer identity and the final ordered page list for labels. A wholesale catalog copy could retain groups used only by omitted pages, and layering separately cloned catalog groups over copied page resources would disconnect the controls from the marks they govern. Flattening layers would discard the ability to toggle them. Verify the saved result by reopening it, reading labels and Info, inspecting the tag tree and rendering before and after a visibility change.
