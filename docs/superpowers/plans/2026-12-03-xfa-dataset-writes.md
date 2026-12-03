# Native XFA dataset writes

The approved design for Beads issue `vdp9.2` edits the native dataset in a hybrid PDF. AcroForm values and widget appearances have their own editing APIs. An AcroForm-only viewer therefore continues to display its existing field value.

1. Exercise the public setters with a repeated scalar and an embedded image. Select each target by an existing, fully indexed `dataPath` returned by `GetXfaDatasetFields()`. Compare the stored values and the surrounding packet contents after saving and reopening both XDP streams and packet arrays. Include an incremental save and a matching AcroForm widget.
2. Locate the selected XML element during parsing and splice its value into the original UTF-8 packet. Preserve sibling order, namespace declarations and unrelated markup. Validate the target, input and document limits before publishing an edit. Store an inline image as base64 text with the image MIME type in the XFA data namespace. [XFA 3.3, Image Data, pp. 146–148](https://pdfa.org/norm-refs/XFA-3_3.pdf#page=146)
3. Give a shared packet or array its own copy so its other owners keep their original data. Reuse an exclusively owned stream when possible so that one incremental save records the final edit. Document the two setters and their hybrid behavior beside the dataset reader.
4. Run the focused XFA tests, then run `npm run typecheck` and `npm test` on the integrated change before closing the issue.
