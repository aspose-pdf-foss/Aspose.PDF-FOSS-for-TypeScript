# Compact adjacent text pages

After a merge, let the caller preview whether the entire body of the next page fits below the text on the selected page. Applying repeats the analysis against the live document. A successful edit removes one page. If only a prefix fits, keep both pages intact and report the reason.

Use the existing single-column geometry checks. Preserve the source text operators and fonts, translate supported annotation geometry and retarget local destinations. Skip layouts with page furniture, tagging, or navigation that the edit cannot preserve. Verify the saved document by reopening it and comparing the resulting text, rendering and interactive geometry.
