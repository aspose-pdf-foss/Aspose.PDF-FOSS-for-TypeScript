# Slice selected pages at displayed heights

> [Compare visible and exported lines](../notes/2026-12-19-page-layout-and-output.md#check-editable-text-after-a-cut)
> in both modes. Reflow exports can repeat clipped text (`tctk`).

> `o2vl.3` added [full-size continuation sheets](../../../README.md#slice-pages-at-unequal-heights).
> The original cropped output remains the default. Both modes use the same cuts.

> `y8zk.4` reached main at `f30a356e`. See [horizontal cuts](../notes/2026-12-19-page-layout-and-output.md#horizontal-cuts)
> for rotated boxes, clipped appearances and off-band text.

Take one or more cut distances per selected source page. Measure them down from the displayed top edge of the CropBox after applying page rotation, in page user-space units. Split only at distinct interior heights in increasing order. Return all pages in their original order, with the bands of each cut page ordered from top to bottom. Preview reports the source-space box for each output page.

Work on a copy. Bake visible supported annotation and widget appearances on cut pages before copying the bands, and clip each band explicitly. Whole pages retain their annotations under the page-copy policy. Old page content remains present in the copied streams outside the clip. This operation controls visible output and does not erase the clipped material.
