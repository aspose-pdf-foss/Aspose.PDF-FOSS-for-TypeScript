# Add links to existing PDF text

Beads `wfgf.5` covers retrofitting links onto visible PDF page text. Provide document-level `PreviewTextLinks(options?)` and `ApplyTextLinks(options?)`. Both inspect the current document and return counts and per-match decisions. Preview is read-only. Apply computes the same decisions before changing annotations.

By default, detect web URLs and email addresses and link each occurrence to its URL or mailto address. In phrase mode the caller supplies literal text and a URI or local GoTo destination. When the phrase occurs multiple times, report the ambiguity. The caller can select a one-based occurrence or explicitly request all matches in reading order.

Preserve an existing link by default. Count an exact match with the same target as already linked. Report an exact match with a different target as a conflict, unless the caller explicitly requests replacement. Update that single annotation in place. Partial overlaps and competing annotations remain conflicts even with replacement enabled. Repeating an application, including after save and reopen, must create no duplicates.

Derive each click region from the transformed glyph corners in page coordinates. In a measured 90-degree text fixture, `Search('Contact')` returned a zero-width rectangle; the transformed corners spanned twelve points across. Cover the matched text on each line, retaining the orientation of its quadrilateral. Verify its position independently from the search result. Adding a link must preserve the underlying page content.
