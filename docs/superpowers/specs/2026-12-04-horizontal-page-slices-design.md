# Slice selected pages at displayed heights

Take one or more cut distances per selected source page. Measure them down from the displayed top edge of the CropBox after applying page rotation, in page user-space units. Split only at distinct interior heights in increasing order. Return all pages in their original order, with the bands of each cut page ordered from top to bottom. Preview reports the source-space box for each output page.

Work on a copy. Bake visible supported annotation and widget appearances on cut pages before copying the bands, and clip each band explicitly. Whole pages retain their annotations under the page-copy policy. Old page content remains present in the copied streams outside the clip. This operation controls visible output and does not erase the clipped material.
