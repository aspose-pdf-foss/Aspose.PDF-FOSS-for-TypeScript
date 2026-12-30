# HarfBuzz shaping references

Use the [saved page checks](../../../docs/superpowers/notes/2026-12-30-multilingual-authoring.md#compare-callback-output-with-the-saved-page)
to compare these records with the measured widths, mark positions and logical text.

Both TrueType files are byte-for-byte copies of the test subsets in HarfBuzz 10.4.0, commit `3ef8709829a5884517ad91a97b32b9435b2f20d1`. Both use face index 0. The test adapter uses the glyph IDs of these exact files, including the unencoded Khmer subscript glyph. [Pinned font directory](https://github.com/harfbuzz/harfbuzz/tree/3ef8709829a5884517ad91a97b32b9435b2f20d1/test/shape/data/in-house/fonts)

| Font | Upstream filename | SHA-256 | Units per em |
| --- | --- | --- | ---: |
| Lohit Devanagari Regular 2.95.4 | `41071178fbce4956d151f50967af458dbf555f7b.ttf` | `147c05de90a82f1a6240a21b40546dad3d7fcdf4b87a7e1e5fb936a46748222a` | 1024 |
| Noto Sans Khmer Regular 2.000 | `3998336402905b8be8301ef7f47cf7e050cbb1bd.ttf` | `3935d02667918e930e952ac220b27d2663ea556b795f3e3f21d2c76489612cdc` | 1000 |

HarfBuzz’s Indic syllable test for `दिसंबर` moves the i-vowel sign before the first consonant and lowers the anusvara by one design unit. Its named glyphs in order are `isigndeva dadeva sadeva anusvaradeva badeva radeva`. The Khmer test moves the vowel before the consonant and places the subscript at (+22, −26) with zero advance. Its glyphs are `uni17C2 uni1781 uni17D21798`. [Indic reference](https://github.com/harfbuzz/harfbuzz/blob/3ef8709829a5884517ad91a97b32b9435b2f20d1/test/shape/data/in-house/tests/indic-syllable.tests) · [Khmer reference](https://github.com/harfbuzz/harfbuzz/blob/3ef8709829a5884517ad91a97b32b9435b2f20d1/test/shape/data/in-house/tests/khmer-misc.tests)

## Reproduce the numeric output

Run from this directory with `hb-shape` 10.4.0. The verified executable came from `harfbuzz-win64-10.4.0.zip`, SHA-256 `8da654e38aa3545a59f160f353909d0c81c29228981fea63db4cf2d918c3d656`. These commands select the OpenType engine and its default features. Input is a list of Unicode scalar values. Output uses zero-based code-point cluster offsets and font design units. Each entry reads `gid=cluster@xOffset,yOffset+xAdvance` with zero offsets omitted. [HarfBuzz 10.4.0 release](https://github.com/harfbuzz/harfbuzz/releases/tag/10.4.0)

```sh
shape() {
  hb-shape --shapers=ot --no-glyph-names --direction=ltr --language=und \
    --cluster-level=0 --face-index=0 --script="$1" --unicodes="$2" "$3"
}
deva=41071178fbce4956d151f50967af458dbf555f7b.ttf
khmr=3998336402905b8be8301ef7f47cf7e050cbb1bd.ttf
d=0926,093F,0938,0902,092C,0930
k=1781,17D2,1798,17C2
shape deva "$d" "$deva"
shape deva "$d,$d" "$deva"
shape khmr "$k" "$khmr"
shape khmr "$k,$k" "$khmr"
```

```text
[6=0+266|2=0+541|5=2+709|1=2@0,-1+0|3=4+537|4=5+436]
[6=0+266|2=0+541|5=2+709|1=2@0,-1+0|3=4+537|4=5+436|6=6+266|2=6+541|5=8+709|1=8@0,-1+0|3=10+537|4=11+436]
[55=0+288|3=0+635|98=0@22,-26+0]
[55=0+288|3=0+635|98=0@22,-26+0|55=4+288|3=4+635|98=4@22,-26+0]
```

The repeated samples expose the final pen position of the first copy. The callback fixtures transcribe these rows. The test saves and reopens the PDF, walks its painted glyphs and compares the selected CIDs and page coordinates with HarfBuzz’s visual order and advances. It exercises each face both as the primary font and as a fallback for Helvetica, and checks logical extraction and wrapping. The test suite runs from the committed data.

## Font licenses and notices

Both fonts use the SIL Open Font License 1.1. The Lohit subset includes its license statement in the font’s copyright record. The Noto subset identifies its source revision as `noto-source:20170915:90ef993387c0`, whose font-source directory contains the license. [Bundled license text](OFL.txt) · [Noto font-source license at that revision](https://github.com/notofonts/noto-source/blob/90ef993387c0/src/LICENSE)

Lohit Devanagari’s embedded notice reads

```text
Copyright 2011-12 Lohit Fonts Project contributors.
<http://fedorahosted.org/lohit>
Open type tables written by:
Pravin Satpute <psatpute AT redhat DOT com>
Sneha Kore <skore At redhat DOT com>
Latin glyphs designed by:
Eduardo Rodriguez Tunni <fontime AT gmail DOT com>

   Licensed under the SIL Open Font License 1.1 (see file OFL.txt)
```

Noto Sans Khmer’s embedded notice reads

```text
Copyright 2016 Google Inc. All Rights Reserved.
```
