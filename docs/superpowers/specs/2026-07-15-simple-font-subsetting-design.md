# Simple-Font Subsetting for `Optimize` — Design

**Issue:** aspose-pdf-foss-for-ts-4by · Optimize: extend font subsetting to simple TrueType + simple CFF
**Follows:** `2026-07-15-document-optimize-design.md` (issue `doo`)
**Date:** 2026-07-15

**Status:** Implemented for simple TrueType and name-keyed CFF.
The [public example](../../../README.md#check-simple-font-subsetting)
isolates the font pass and checks extracted text after saving.
For the later Type 1 and OpenType CFF paths, [compare the two Nimbus Sans inputs](../notes/2026-12-19-cff-subsetting.md#compare-type-1-and-opentype-cff)
and inspect the saved program in its original container.

## Scope

`doo` initially handled Type0 with Identity-H. `4by` added one-byte
codes for simple TrueType and Type1C. The current optimizer also
handles Type 1 programs in `/FontFile` separately. Type 3 fonts are
skipped, but scanning their glyph procedures can uncover uses of other
embedded fonts.

## Preserving glyph names

The original TrueType shrinker could already keep the needed mapping
tables. Simple CFF required a separate writer.
For `gfs`, a simple font protects the [`post` names of the whole program](2026-07-15-post-v3-downgrade-design.md).
Check `/g03` and its outline after saving the [shared input](../notes/2026-12-19-cff-subsetting.md#compare-glyph-name-retention).

`shrinkCff` (fontshrink.ts) re-assembles through `assembleCidCff`, which emits a
**CID-keyed** program: a `/ROS`, a charset publishing `gid → CID` integers, an
FDArray/FDSelect, and a String INDEX holding only `Adobe`/`Identity`. That is
correct for `CIDFontType0`, where the viewer resolves CID → charset → GID.

A simple CFF (`FontFile3` `/Subtype /Type1C`) resolves the other way: code →
glyph **name** (PDF `/Encoding` + `/Differences`, or the CFF's built-in Encoding)
→ charset **SID** → GID. Passing one through `shrinkCff` discards every glyph
name and the built-in encoding, and hands the viewer a CID-keyed program under a
simple font dict — invalid, not merely lossy. Simple CFF therefore needs a
**name-keyed shrink path**, which is the larger half of this issue.

## Invariant

Unchanged from `doo`, and it drives every decision below:

> A glyph is blanked only when every site that could reference it was scanned
> successfully, and only when no plausible viewer chain resolves any shown code
> to it.

This is the intended safety rule. The current scanner can lose the
selected font across page streams or after a graphics state restore.
In [both cases](../notes/2026-12-19-cff-subsetting.md#check-the-active-font)
(`begq`, `bwdv`) a shown glyph loses its outline despite a successful
mapping for the same byte when the font is selected explicitly.

## Design 1: candidate unions instead of a single mapping

Simple fonts have **more than one defensible code→GID chain**, and viewers differ
on which they pick. A symbolic TrueType that also carries `/Differences`, or a
CFF with both a PDF `/Encoding` and a built-in one, are ambiguous by construction.
Picking one chain and hoping is exactly the hazard this issue exists to avoid;
skipping every ambiguous font gives up most of the real-world win.

So the scan takes the **union** of every plausible chain's answer:

```ts
interface CodeMapper {
  codeWidth: 1 | 2;
  /** Every GID any plausible viewer chain could show for `code`.
   *  `undefined` — no chain resolved it — forces a skip. */
  gidsOf(code: number): number[] | undefined;
}
```

A union is safe in one direction only, which is the direction that matters: keep
a glyph some chain might show and, at worst, waste a few hundred bytes. A chain
that fails to resolve is not a hazard — a viewer following it renders `.notdef`,
so there is no glyph to preserve. Only when **all** chains fail is the code
unaccounted for, and the font is skipped with a reason.

Type0 keeps its single exact chain and returns a one-element array.

## Design 2: simple TrueType (PDF 32000 9.6.6.4)

`shrinkGlyf` already copies `cmap`/`hmtx`/`hhea`/`maxp` verbatim and never
renumbers, so a simple TrueType needs no shrinker work — only the scan.

[The usage scan](../../../src/glyphusage.ts) collects candidates
independently of the symbolic flag. For each shown byte, try all
available paths.

- In Windows symbol `cmap` (3,0), look up the raw byte first, then
  `0xF000 | code` if the raw lookup fails. A Macintosh (1,0) table
  contributes a separate raw-byte candidate.
- Resolve `/Encoding` and `/Differences` to a single Unicode scalar
  and look it up in the selected Unicode subtable. With no encoding
  entry, try both WinAnsi and StandardEncoding.
- Match an explicit glyph name against the `post` names. This handles
  names outside the Adobe Glyph List even if Unicode lookup fails.

`SfntFont.cmapSubtable` exposes the individual subtables. A version
3 `post` table supplies no names. If no path is available the scan
reports `TrueType font has no usable cmap subtable`. If a particular
shown code has no candidate, the report identifies the code.

## Design 3: simple CFF

### Shrink path: `shrinkNameKeyedCff`

Same sparse-blanking contract as the CID path — `numGlyphs` and GID numbering
intact, unused charstrings replaced by a bare `endchar` — but the program is
re-assembled **name-keyed**, preserving every structure the code→name→GID chain
runs through:

| Region | Treatment |
|---|---|
| Name INDEX | copied |
| String INDEX | **copied verbatim** — keeps every SID ≥ 391 valid |
| charset | **raw bytes copied** — SIDs unchanged; predefined (0/1/2) left as-is |
| Encoding | **raw bytes copied** — predefined (0/1) left as-is |
| Private DICT | raw bytes copied, `Subrs` (op 19) dropped |
| Subroutines | Empty Global Subr INDEX. Local subroutines are omitted after flattening the retained CharStrings. |
| CharStrings INDEX | rebuilt, same count, unused → `endchar` |

charset and Encoding are copied as **raw bytes** rather than re-emitted from a
parse. Re-emitting charset as format 0 would work but inflates a range-coded
charset; re-emitting Encoding cannot express a glyph with no code in either
format. Copying needs only a length computation (charset: format 0 →
`1 + 2*(numGlyphs-1)`; formats 1/2 → walk ranges until `numGlyphs` is covered.
Encoding: format 0 → `2 + nCodes`; format 1 → `2 + 2*nRanges`; `+ 1 + 3*nSups`
when the high bit is set).

**Top DICT** is re-emitted from **byte spans**, not from `parseDict`'s decoded
numbers: real (BCD) operands like `FontMatrix` and unknown operators are copied
verbatim, and only the offset-bearing operators — `charset` (15), `Encoding`
(16), `CharStrings` (17), `Private` (18) — are rewritten, each in the fixed
5-byte `dictInt5` form. Fixed width means the Top DICT's length is known before
its offsets are, so the program lays out in a single pass, exactly as
`assembleCidCff` already does.

New: `parseDictSpans` (cffsubset.ts) and `src/cffstrings.ts`, the 391 CFF
standard strings — needed to turn a charset SID into a glyph name.

### Usage chain

Build `byName` from the charset using standard strings and the String
INDEX. Derive `byUnicode` with `glyphToUnicode`. Combine results from
the following mappings.

1. Match a `/Differences` name directly to a charset name.
2. With a PDF encoding, also look up the character through the Unicode
   values of the charset names.
3. Include the CFF's embedded code-to-GID map when available. It is the
   only path when the PDF omits `/Encoding`.

The CFF charset and Encoding serve different purposes. A predefined
charset supplies glyph names. Encoding selectors 0 and 1 supply no
embedded map to `builtinEncoding()`. If no path resolves a shown byte,
retain the entire program and report the reason.

### `optimize.ts` dispatch

`FontFile3` `/Subtype /Type1C` routes to `shrinkNameKeyedCff`; `CIDFontType0C`
keeps `shrinkCff`. This phase skipped `/OpenType` whole-font programs.
The [current optimizer](../../../test/optimize-otto.test.ts) can rebuild
their `CFF ` table inside the sfnt. The [authoring writer](2026-07-13-cff-subsetting-design.md)
instead emits a bare CID-keyed subset when possible.

## Testing

See the [measured glyph counts](../notes/2026-12-19-cff-subsetting.md#simple-fonts-in-existing-pdfs).
The optimizer groups usage by embedded stream before changing any
descriptor. Combine the GIDs from all users. An incomplete user blocks
the rewrite. Report one result per program and keep the original when
the new compressed stream would save no bytes.
The [shared TrueType fixture](../notes/2026-12-19-cff-subsetting.md#shared-font-programs)
for `4hf` checks a simple font and a Type 0 font using one descriptor.
With [separate descriptors](../notes/2026-12-19-cff-subsetting.md#compare-two-descriptors-for-one-program)
the original can survive alongside the subset (`hz42`).

Fixtures live in `test/helpers/build-cff.ts` (a name-keyed
CFF with a real charset, String INDEX, and built-in Encoding) and
`test/helpers/build-optimize-pdf.ts` (simple-TrueType and simple-CFF PDFs).

- symbolic TrueType via (3,0) with and without the `0xF000` offset;
- symbolic TrueType via (1,0) format 0;
- nonsymbolic TrueType through `/Differences` → Unicode → (3,1);
- a `/Differences` name outside the AGL resolved through `post`;
- a TrueType with no usable cmap subtable → skipped, reason reported;
- simple CFF through `/Differences` → charset, and through the built-in Encoding;
- a name-keyed shrink round-trips: charset names and Encoding survive,
  the Private DICT loses its Subrs entry and retained outlines stay drawable,
- `GetText()` is byte-identical before and after `Optimize` for every fixture;
- existing Type0 coverage and the full suite stay green.
