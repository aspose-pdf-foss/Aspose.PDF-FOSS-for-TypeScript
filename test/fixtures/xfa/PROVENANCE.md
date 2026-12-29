# XFA test fixtures — provenance

Hybrid XFA forms from a third-party producer, here to validate the
`xfa*.ts` conversion against bytes this repo did not produce. Tests in
`test/xfa-real.test.ts`.

| Fixture | Source | Pages | AcroForm fields | XFA | Shape |
|---|---|---|---|---|---|
| `irs-f1040.pdf` | <https://www.irs.gov/pub/irs-pdf/f1040.pdf> | 2 | 199 | yes | **hybrid**, mostly positioned |
| `irs-fw9.pdf` | <https://www.irs.gov/pub/irs-pdf/fw9.pdf> | 6 | 23 | yes | **hybrid**, one declared `<pageArea>` |
| `uscis-i130.pdf` | <https://www.uscis.gov/sites/default/files/document/forms/i-130.pdf> | 12 | 450 | yes | **hybrid**, one declared `<pageArea>` |
| `uscis-i765.pdf` | <https://www.uscis.gov/sites/default/files/document/forms/i-765.pdf> | 7 | 161 | yes | **hybrid**, one declared `<pageArea>` |
| `dod-dd1391.pdf` | <https://www.esd.whs.mil/Portals/54/Documents/DD/forms/dd/dd1391.pdf> | 1 | 62 | yes | **hybrid**, fillable master-page field |
| `dod-dd1155.pdf` | <https://www.esd.whs.mil/Portals/54/Documents/DD/forms/dd/dd1155.pdf> | 1 | 90 | yes | **hybrid**, master-page Reset button |
| `dod-dd2952.pdf` | <https://www.esd.whs.mil/Portals/54/Documents/DD/forms/dd/dd2952.pdf>, via the Wayback Machine | 3 | 53 | yes | **hybrid**, three page areas, master Reset on the second |
| `dod-dd3183.pdf` | <https://www.esd.whs.mil/Portals/54/Documents/DD/forms/dd/dd3183.pdf>, via the Wayback Machine | 2 | 84 | yes | **hybrid**, a draw sharing a field's name; radio groups with unnamed members |
| `dod-dd3019.pdf` | <https://www.esd.whs.mil/Portals/54/Documents/DD/forms/dd/dd3019.pdf>, via the Wayback Machine | 5 | 1,065 | yes | **hybrid**, draws sharing a subform's and a field's name |
| `dod-dd3218.pdf` | <https://www.esd.whs.mil/Portals/54/Documents/DD/forms/dd/dd3218.pdf>, via the Wayback Machine | 5 | 331 | yes | **hybrid**, long flows of stated mm heights |
| `dod-dd3207.pdf` | <https://www.esd.whs.mil/Portals/54/Documents/DD/forms/dd/dd3207.pdf>, via the Wayback Machine | 10 | 609 | yes | **hybrid**, check buttons beside a left caption |

- Producer, from each file's own `/Info`: **`Designer 6.5`** — Adobe LiveCycle
  Designer, which is the authoring tool this feature was designed around.
- Fetched **2026-09-09**.
- SHA-256:
  - `irs-f1040.pdf` — `3d31c226df0d189ced80e039d01cf0f8820c1019681a0f0ca6264de277b7e982` (220,237 bytes)
  - `irs-fw9.pdf` — `2d420cbb4123dcf1fb82595b2359cfbb5d81f00b9df9d359fcc7af361d093f53` (140,815 bytes)
- **Licence:** works of the United States federal government, not subject to
  copyright in the US (17 U.S.C. § 105), so they can be committed. The suite
  stays hermetic: no network, no Acrobat, nothing to install.

## Native data and conversion events

The [dataset tests](../../xfa-dataset-fields.test.ts) compare indexed
paths with the existing AcroForm names in `irs-fw9.pdf` and
`dod-dd3183.pdf`. The unbound W-9 page subform adds a step to the
template name. In DD 3183 the title draw consumes index zero, so the
first title datum binds to the second title instance. The [write tests](../../xfa-dataset-write.test.ts)
also compare the W-9 widget value and normal appearance before and after
a native data edit.

The [event test](../../xfaconvert-events.test.ts) takes the original
template from `dod-dd1155.pdf`. The distributed file has signature fields
and explicit blanks for both operands and the result. The test puts the
template into a fresh unsigned document with operands 3 and 12.5 and
no dataset answer for `twenty3A`. The expected product of 37.5 comes
from the template expression. This is a calculation check using new data.
See [XFA verification](../../../docs/superpowers/notes/2026-12-18-xfa-data-and-events.md)
for the saved-value and event comparisons.

## Why a hybrid form is an oracle

A static XFA form carries **two independent descriptions of one field set** —
the XFA `template` packet, and the `/AcroForm` LiveCycle generated from it. The
test strips `/AcroForm /Fields` in a copy, leaving `/XFA` intact, converts from
the template **alone**, and compares the result against what Adobe wrote. The
code under test cannot see the answer.

That is the `cff.ts`-charstrings-checked-against-`hmtx` arrangement, and it
validates the SOM naming, the type mapping and the whole geometry pipeline —
units, anchors, offset accumulation, the y-flip, page identity, the medium
check — against numbers we did not compute.

## What it found

**It found a real bug on its first run, which is the whole reason it exists.**
The design never mentioned `<caption>`. An XFA field's box includes its label,
and the AcroForm widget covers only the **edit region** — the box minus the
caption's `reserve`, on the side its `placement` names. `f1_01` is 280.8pt wide
with `reserve="68.0156mm"` (192.8pt); Adobe's rect is exactly 88pt. Before the
fix the worst rect error across 151 placed fields was **229pt**; after it,
**12pt**, with 100 of 151 inside 1pt.

It then found a **second** rule the design missed, and **corrected the guess the
bug for it had been filed on**: the remaining point-or-two is the field's own
`<margin>` insets, and the `<border>` contributes nothing whatever. That bug
supposed the half-point was "a 1pt border the widget is inset by half of"; it is
`topInset="0.1764mm"` read literally. What settles it is a sweep rather than a
single field — over all **54 distinct `textEdit` declaration shapes** in `f1040`
the width error was exactly `leftInset + rightInset` and the height error exactly
`topInset + bottomInset`, with **no exception**, while the border edge thickness
varied independently across those same rows and moved nothing (`f2_01` carries a
visible `0.3528mm` edge and matches Adobe exactly). Worst error **12pt → 6.4pt**,
and the count matching Adobe *exactly* went **53 → 105 of 151**.

**What the corpus cannot say** is the ORDER of the two subtractions: both take
fixed amounts off named edges, so the resulting rect is identical either way, and
`f1040` never pairs a caption with an inset on the same edge. Only the two
refusal guards differ.

It then found a **third** rule, and this one was settled by the form we do
**not** place. A `<checkButton size="...">` states the button's own box, not the
field's: every one of Adobe's 54 button rects across *both* files is exactly 8×8
for `size="2.8222mm"`, where the reduced field box is commonly 12×12. The
placement default is the interesting half — no field in either form states
`hAlign`, so every observed case is the default, and it turns out to be **two**
defaults: a caption on the **right** puts the button flush **left**, while a
caption on the left, or none at all, puts it flush **right**. `fw9` is what
settles it. We decline to place that form, so no test compares our rects
there — but Adobe's are still in its `/AcroForm`, and three of its buttons share
`x="14.4"` while all three rects begin at exactly 73.0. Of the four possible
pairings only this one makes a caption-right field and a caption-less one land
on the same edge, and it then reproduces **all 8** of that form's buttons on both
axes from a single page origin of 57.6. **A form in the `dataOnly` path is still
evidence about the arithmetic.**

It also **confirmed the one interpretation this feature adds beyond its
design** — that the layout chain starts *below* the subform carrying the
`<pageSet>`. `f1040`'s root subform is `layout="tb"`; read from the document
root, "every ancestor must be `position`" would place **zero** fields and the
whole positioned route would be dead code. It places 151.

It then found a **fourth**, and this one was not a missing rule but a refusal
(`b1xv`). Eight `f1040` fields omit their own `x`, and the three `c1_8` omit
`y` too: `Address_ReadOrder`, `Checkbox_ReadOrder`, `RoutingNo` and
`AccountNo`, all in `position` subforms. The converter read an absent
**ancestor** `x`/`y` as XFA's default of 0 but refused the field's own, so all
eight were left without a widget. Read as 0, every one lands exactly on Adobe's
rect, so the equality grew from 151 fields to **159**.

## The USCIS forms (`cb07`)

`uscis-i130.pdf` and `uscis-i765.pdf` (Designer 6.5, fetched **2026-10-09**,
US federal works under the same 17 U.S.C. § 105 terms) are here because they
made `ConvertXfaToAcroForm` **throw**, where its contract is to report what it
cannot convert. SHA-256:

- `uscis-i130.pdf` — `7fc733d4639995d6ad4798f1031464d044bd0da4233caa4ada886e79e762a88f` (729,861 bytes)
- `uscis-i765.pdf` — `9ac0eae287749d4c2dfa0a591f464cc2124c18647c10e999b59484f090e0dc7d` (467,424 bytes)

They carry two shapes no hand-built fixture had. i-130's State lists repeat
the export `UT` and its class-of-admission list holds an EMPTY item, in the
template's `<items>` and in Adobe's own `/Opt` alike. So a document's option
list is data, and the plan used to refuse it as if a caller had written it.
i-765's datasets bind an EMPTY datum to its four State lists. That means no
selection, and reconciling it used to throw `choice field has no option ''`.
`test/xfa-real.test.ts` asserts only what `cb07` settled.

**They then settled how an UNNAMED container is named (`fdq3`), which neither
IRS form could, since those name every container.** LiveCycle spells it by
class — `form1[0].#subform[1].Pt2Line10_State[0]` — and counts every index
below it over the nearest NAMED container: I-130's twelve page subforms are all
unnamed, so its unnamed areas are numbered `#area[4]` to `#area[8]` across the
whole form, and a field name that recurs in a later page subform is `[1]`.
I-765's one unnamed area is `#area[1]`, after a named area in the same named
`Page3`. The converter used to leave the level out, so none of I-130's fields
reconciled and conversion added a second copy of all 438. Converting from the
template alone now reproduces every body-field name of both forms, and the
hybrids reconcile every one. Counting per parent instead reproduces 428 of
I-130's 438, which is what the scoping rests on.

**What they show that is only partly settled (`d3mq`):** both forms carry three
fields on their master page. Adobe writes one of them, a PDF417 barcode whose
value a layout script computes, once per page as a text field
(`#pageSet[0].Page1[n]`, 12 on I-130 and 7 on I-765). The other two are hidden
off-page counters, and Adobe does not write them at all. The converter now
reports all three under Adobe's name for the first instance, which the tests
assert, and creates none of them. The barcode is refused for being a barcode,
and per-page instances wait on page identity. The body-name comparison still
leaves `#pageSet` out. Both forms also declare one `<pageArea>` against several
pages, so neither is placed.

## The flow oracle (`164g.5`)

A static save is not only an oracle for **positioned** layout. Designer runs
Adobe's own layout engine over the whole template before it writes
`/AcroForm`, so a field inside a **flowed** subform has an Adobe rect too, even
though the template states no position for it. That is the oracle the dynamic
layout epic (`164g`) is checked against, and it needed no new bytes.
`test/helpers/xfa-flow-oracle.ts` pairs each flowed field's template chain with
Adobe's rect, read from the original file, and `test/xfa-flow-oracle.test.ts`
pins what it contains.

- **`f1040`: 40 flowed fields**, all in `Table_Dependents` on page 1. They
  cover three chains: 16 text cells under `table` › `row`, 8 check buttons
  under `table` › `row` › `position`, and 16 check buttons under `table` ›
  `row` › `lr-tb`. Since `164g.1` the converter places all 40, so this form
  converts with nothing left bare.
- **`fw9`: none.** Its 73 `tb` subforms hold no fields. All 23 fields have a
  positioned chain, and the form reaches `dataOnly` only through the
  page-count rule.
- The rects are internally consistent with a table. The four text rows are
  each 12pt tall and abut exactly, and the four columns align across all rows,
  which the test asserts so a misread fixture shows up as red.

Since `164g.1` the oracle is asserted for **correctness**, not only for what it
contains: all 40 flowed fields are laid out by `src/xfaflow.ts` and land on
Adobe's rects to 0.01pt (`test/xfa-flow-oracle.test.ts`), and
`test/xfa-real.test.ts`'s equality covers all 199 fields. What the oracle cannot
see, because f1040 does not contain it: `tb` stacking, an `lr-tb` that wraps,
`colSpan`, `-1` columns, short rows, `presence`, growable containers with
margins, and every refusal. Those rest on hand-built cases.

## Pagination (`164g.3`)

fw9, I-130 and I-765 each declare ONE `<pageArea>` for 6, 12 and 7 pages --
LiveCycle's ordinary way of saying "this page repeats" -- and every field of
all three was refused until pages became an output of layout. Now the root
subform's children are paginated into instances of that page area, and
`test/xfa-real.test.ts` converts each from the template alone and compares
every placed BODY field's rect AND page with Adobe's: **fw9 23, I-130 438,
I-765 154 -- every body field Adobe wrote, each on Adobe's page, worst
0.01pt.** Master-page fields (the USCIS barcode) are `d3mq`'s and left out.

- **fw9's odd page subforms are `h="10.999597in"`** (791.971pt) in a 791.968pt
  content area: 0.003pt too tall for an EMPTY page. Each lands on its own page
  under XFA 3.3 p. 295's override, which Adobe's page assignment confirms.
- **It found a `17vo` misreading.** 98 USCIS check buttons state no
  `<checkButton size>`, and `17vo` left an absent size at the whole edit
  region. Adobe drew every one 10x10, which is XFA 3.3's stated default ("The
  default is 10pt"); f1040 and fw9 could not show it, since every button there
  states its size. Before the fix 371 of I-130's and 122 of I-765's rects were
  exact; after it, all.
- **The ceiling:** one producer, and page subforms that each fill exactly one
  page, so no content area is ever shared by two page subforms or overflowed.
  The first page subform of each form carries no `startNew` break, so the
  start-point rule (no blank first page) is pinned by hand-built cases alone.

## What it does NOT cover — read this before trusting a green run

- **No second XFA implementation arbitrates our output.** This compares against
  one producer's `/AcroForm`, which is strong evidence for the forms it covers
  and is **not** conformance evidence. No XFA implementation is installed and
  none can be.
- **The flow oracle has no `tb` chain**, no `<occur>` repetition and no
  data-driven page breaking. It is one table on one page, and the table has a
  fixed number of rows. Those shapes need a genuinely dynamic form, and the
  machine that produced this oracle has Acrobat in Reader mode, which cannot
  flatten one. `164g.6` supplies them from pdf.js instead, over a genuinely
  dynamic federal form: see `../xfa-dynamic/PROVENANCE.md`.
- **No residual geometry rule remains**, so `xfa-real.test.ts` asserts an
  **equality**: all 199 rects reproduce Adobe's to within a hundredth of
  a point, worst 0.0006pt — floating-point residue from the mm→pt conversions
  and nothing else.

  That assertion is a **regression fence for three rules at once**: disable the
  caption rule and the count collapses to about 1; disable the margin rule and
  it falls to 53 with the worst error at 12pt; disable the check-button rule
  and it falls to 105 with the worst error at 6.4pt.
- **Three check-button configurations appear in neither fixture**, so they are
  covered by `test/xfageom.test.ts` alone and are not measured against Adobe: a
  stated `<para hAlign>` (honoured, and it outranks the caption-derived
  default), a caption placed `top` or `bottom`, and a **left** caption with a
  non-zero reserve. The last two fall under the `right` default by the same
  rule.
- **`px`, `pc` and `em` measurements appear in neither fixture**, so their
  refusal is covered by `test/xfageom.test.ts` alone.
- **No non-`topLeft` `anchorType` appears in either fixture**, so the anchor
  arithmetic is builder-covered only (`test/xfageom.test.ts`).
- **No dynamic XFA form is vendored HERE** (`../xfa-dynamic/` holds one,
  with pdf.js goldens rather than Adobe rects). Since `164g.3`, `irs-fw9.pdf`
  no longer reaches the `dataOnly` path: its six pages are laid out from its
  one page area.
- **`<occur>` repeating subforms** are not exercised by either fixture, so
  Interpretation 3 (a repeating subform is flow-laid) is builder-covered only.

## Reproducing

```bash
curl -o test/fixtures/xfa/irs-f1040.pdf https://www.irs.gov/pub/irs-pdf/f1040.pdf
curl -o test/fixtures/xfa/irs-fw9.pdf   https://www.irs.gov/pub/irs-pdf/fw9.pdf
curl -o test/fixtures/xfa/uscis-i130.pdf https://www.uscis.gov/sites/default/files/document/forms/i-130.pdf
curl -o test/fixtures/xfa/uscis-i765.pdf https://www.uscis.gov/sites/default/files/document/forms/i-765.pdf
```

The IRS revises these forms annually and does not version the URL, so a later
fetch will **not** match the hashes above. That is why the bytes are committed
rather than downloaded by the suite.

## DoD DD 1391 and DD 1155 (d3mq)

US Department of Defense forms from
`https://www.esd.whs.mil/Portals/54/Documents/DD/forms/dd/`, US federal works,
fetched **2026-10-12**. Producer, from each file's own `/Info`: **`Designer 6.5`**.

- `dod-dd1391.pdf` — `1cc33c0949c8e8cc21c0d013afe92b725ac12cddfb7e75875f70bee9b5fe12f2` (49,311 bytes)
- `dod-dd1155.pdf` — `005699455b6c3a1c4cb61ee0af8145cf45c9e4b7d7214982085e6a2b4c1b679e` (85,219 bytes)

The site refuses scripted access (an Akamai "Access Denied" page — it began
doing so during the scan that found these), so re-fetching needs a browser.
Compare against the hashes above.

**What they show:** the only FILLABLE master-page field found in 92 federal
forms scanned. DD 1391's `NumericField1` ("PAGE NO.", a visible `numericEdit`
with a caption reserve, `bind match="none"`, no script) and both forms' Reset
buttons sit on a `<pageArea>`, and Adobe wrote each as
`form1[0].#pageSet[0].Page1[0].<name>[0]`. Converted from the template alone,
every one lands on Adobe's name and rect — measured from the PAGE origin, not a
content area. Adobe writes NO Save or Print button: they sit in a
`presence="inactive"` subform.

**What they do NOT show:** a master field repeated across pages (both forms are
one page; the USCIS barcode names pin multi-instance numbering). Until `bkdi`
they showed nothing about their BODY fields either, which were refused ("wraps
after a line of mixed heights"); that refusal is also why the three-page DD 1610
and DD 2952, which carry master Reset buttons on two page areas, were not
vendored -- their body laid out one page against three.

Since `bkdi` they also anchor BODY layout. Both bodies flow as `lr-tb` lines of
mixed heights, which the engine refused until then. Converted from the template
alone, all 62 (DD 1391) and 87 (DD 1155) positioned fields land on Adobe's page
and rect (`test/xfa-real.test.ts`). They settled two rules the specification
leaves open: the next line starts below the TALLEST item on the line, and a
container's `min*` is not applied in a flowed parent (DD 1155's `thirty`). DD 1391
alone cannot tell the tallest item from the last or the first; DD 1155 can.
DD 2952 is vendored since `164g.10` (below); DD 1610 is not, and is not XFA.

## DoD DD 2952 (`164g.10`)

US Department of Defense form, a US federal work. Producer and creator, from
its own `/Info`: **`Designer 6.5`**. The DoD site refuses scripted access
(above), so it was fetched from the **Wayback Machine** capture of
`https://www.esd.whs.mil/Portals/54/Documents/DD/forms/dd/dd2952.pdf` at
`20260201221730`, as raw bytes (the `id_` form), on **2026-10-14**. Its SHA-1
matches the digest Wayback's CDX index records for that capture
(`CLRG2JAGZRVT7SECTKTLS5LFMRKE4XCC`).

- `dod-dd2952.pdf` — `bc89e80391224731da10adc83367052cffa12c92ddee6e4d1d93e65879b1d6c4` (82,511 bytes)

```bash
curl -o test/fixtures/xfa/dod-dd2952.pdf   'https://web.archive.org/web/20260201221730id_/https://www.esd.whs.mil/Portals/54/Documents/DD/forms/dd/dd2952.pdf'
```

**What it shows that DD 1391 and DD 1155 cannot:** three pages on THREE
DIFFERENT page areas (`Page1`, `Page2`, `Instructions`), each later one
reached by a `breakBefore targetType="pageArea"` on its page subform -- the
first Adobe-checked targeted page-area break here -- with the master Reset
button on `Page2`, the second page. Adobe names it `Page2[0]` on page 2, so
it is the first real-world evidence that master instances are counted per
PAGE AREA rather than by page index (until now that rested on a builder case
and the USCIS barcode, where every page is `Page1` and the two agree).
Converted from the template alone, all 53 fields land on Adobe's page and
rect, and the hybrid as published reconciles all of them.

**Measured:** numbering master instances by page index, or ignoring a
page-area break's target, each reddens exactly the three DD 2952 cases in
`test/xfa-real.test.ts` and nothing else.

**What it does NOT show:** a master field repeated across pages -- `Page2`
is used once. The Save/Print buttons on `Page1` sit in a
`presence="inactive"` subform, as on DD 1391.

**DD 1610 is not vendored.** Every Wayback capture of `dd1610.pdf` from
2024-09 to 2026-02 has one digest (`BF2VOFP32Y6IDAC65SA5DEPFCAMFGJTX`), and that
file is 2 pages of PScript5/Acrobat Distiller 8.2.2 with a plain AcroForm and no
`/XFA`. `d3mq`'s scan, whose downloads were not kept, listed DD 1610 among the
XFA hybrids with a master Reset; either the site served a later revision or the
scan misattributed it. The design's "Reset buttons on two page areas" does not
hold for DD 2952 either: it has one.

**Since `164g.24`, the rest of DD 1610's history.** The issue checked only the
`esd.whs.mil` captures. The older host,
`www.dtic.mil/whs/directives/infomgt/forms/eforms/dd1610.pdf`, has four other
revisions on Wayback. One of them, `20061217011615` (844,389 bytes), IS an XFA
hybrid, produced by **Adobe Designer 7.0**. But it has no master-page field at all,
so it shows nothing the vendored forms do not, and it is not vendored either.

## DoD DD 350 (`164g.24`)

US Department of Defense form, a US federal work. Producer and creator, from
its own `/Info`: **`Designer 6.4`**. Fetched from the **Wayback Machine** capture
of `https://www.esd.whs.mil/Portals/54/Documents/DD/forms/dd/dd0350.pdf` at
`20240927071845`, as raw bytes, on **2026-10-19**. Its SHA-1 matches the digest
Wayback's CDX index records for that capture (`BYA2QLN5TRIYH6EH52UMDCYXRIAQXZPY`).
It was found by scanning every DD form the CDX index lists under that prefix
(1,219 captures) for an `/AcroForm` name of the shape
`#pageSet[0].<area>[n > 0]`. Adobe writes such a name only for a master field
on a SECOND or later instance of one page area.

- `dod-dd350.pdf` — `f464175814d92d8fcd9fd0941d8944ce3d41b8f844b69418603eab186ffcc7ce` (90,378 bytes)

```bash
curl -o test/fixtures/xfa/dod-dd350.pdf 'https://web.archive.org/web/20240927071845id_/https://www.esd.whs.mil/Portals/54/Documents/DD/forms/dd/dd0350.pdf'
```

**What it shows that no other fixture does:** a master field CREATED on several
pages of ONE page area, with Adobe's rect for each instance. Its four pages are
all `Page1`, and Adobe writes its Reset button as `Page1[0]` through `Page1[3]`.
Until now multi-instance numbering rested on a builder case and on the USCIS
barcode, which is refused for its kind and so pins only the NAMES. Converted
from the template alone, all 93 of its non-signature fields land on Adobe's page
and rect, the four Reset instances included. Its signature field is refused, as
every `<signature>` is.

**Measured:** naming every instance `[0]` reddens DD 350 in both loops of
`test/xfa-real.test.ts` (the master fields and the body), beside the builder
cases and the USCIS barcode cases.

**What it does NOT show:** the published hybrid reconciling. Like DD 1155 it
carries a signature field, and a signed-capable document is refused as
published. Its Save and Print buttons sit in a `presence="inactive"` subform, as
on DD 1391.

**The rest of that scan.** Of the 1,170 forms it reached, 399 could not be
fetched or opened, so the tally is a lower bound. 278 are XFA, and 33 of those
name a master field. 12 name one on a REPEATED page-area instance: DD 350, DD
3019, 3183, 3201, 3202, 3207, 3216, 3217, 3218 and 3226, SD 823 and WHS 29-2.
Every one is Designer 6.4 or 6.5, except DD 3019, which is LiveCycle Designer
11.0. Converted from the template alone, eight more match Adobe on every
non-signature field: DD 3201, 3202, 3216, 3217 and 3226, SD 823, WHS 29-2, and
DD 350 itself. DD 350 was vendored as the smallest clear case. Three disagree,
and each is filed with its form named:

- DD 3183 and DD 3019 have occurrence indices in some names that differ from
  Adobe's (`164g.33`). Fixed, and both vendored: see below.
- DD 3207 has two check buttons that land off Adobe's rects (`164g.34`), which
  the scan read as radio buttons. Fixed, and vendored: see below.
- DD 3218 has 55 fields 0.0103pt off, just past the 0.01 bound (`164g.35`). Fixed, and vendored: see below.

## DoD DD 3183 and DD 3019 (`164g.33`)

US Department of Defense forms, US federal works, fetched from the **Wayback
Machine** as raw bytes on **2026-10-20**. Each SHA-1 matches the digest
Wayback's CDX index records for its capture.

| Fixture | Capture | Producer (`/Info`) | CDX digest |
|---|---|---|---|
| `dod-dd3183.pdf` | `20231203165143` | **`Designer 6.4`** | `E5MDHMAJYESZHMYTTSKQ6KW3WPYTBC6G` |
| `dod-dd3019.pdf` | `20201016195012` | **`Adobe LiveCycle Designer 11.0`** | `QKOCR7BTSZKYGAOA7YC2FQWSGGHG3B4P` |

- `dod-dd3183.pdf` — `dd0e6dd4d6722c47ad1b806b4e9167ef8c59f84afaf5098cb72b89d0892a6312` (107,798 bytes)
- `dod-dd3019.pdf` — `097bbb81c91da269414fe31a9ec1c6bdb68a57ac7b62c9270bd120a607085ac0` (656,451 bytes)

```bash
curl -o test/fixtures/xfa/dod-dd3183.pdf 'https://web.archive.org/web/20231203165143id_/https://www.esd.whs.mil/Portals/54/Documents/DD/forms/dd/dd3183.pdf'
curl -o test/fixtures/xfa/dod-dd3019.pdf 'https://web.archive.org/web/20201016195012id_/https://www.esd.whs.mil/Portals/54/Documents/DD/forms/dd/dd3019.pdf'
```

**These are OLDER revisions, on purpose.** The scan that filed `164g.33` read
these captures. Every later revision of both forms already matched Adobe before
the fix: DD 3183 from 2024-03 on (its radio groups became check boxes, and only
its `title` still differs before 2026-02), DD 3019 from 2023-11 on. Vendoring the
current file would have pinned nothing.

**What they show that no other fixture does:**

- **A named `<draw>` takes an occurrence index.** DD 3183 has
  `<draw name="title">` before `<field name="title">`, and Adobe writes the field
  `title[1]`. DD 3019 has `<draw name="Pulses">` before `<subform name="Pulses">`,
  which Adobe writes `Pulses[1]`, and `<draw name="notified">` before two fields
  `notified`, which it writes `[1]` and `[2]`.
- **An `<exclGroup>` whose members are UNNAMED is still a radio group.** DD 3183
  writes 14 of its 15 radio lists that way. We dropped each one whole, with
  nothing reported. Adobe writes the group with unnamed widget kids.
- **Adobe writes those groups with an `/Opt` array**, naming the widget states
  `0`, `1`, `2` (32000-1 12.7.4.2.4). We name each state by its export value. The
  test compares them widget by widget, through `/Opt`. Filed as a representation
  choice, not a defect.

The [template comparison](../../xfa-real.test.ts) strips the AcroForm
fields from a copy. All 69 non-signature names of DD 3183 and all 1,065
of DD 3019 match Adobe's. The test places 69 and 952 fields respectively.
For DD 3019, the DPL checkbox now respects its left caption (`164g.34`).
Seven LFT fields previously placed 8 pt too high now lack geometry because
the caption needs Myriad Pro and the test cannot resolve it (`164g.36`).
Of the 952 placements, six have a 0.001 pt offset (`164g.38`).
On the [intact hybrid](../../../docs/superpowers/notes/2026-12-19-interactive-forms-and-xfa.md#repetition-page-masters-and-field-names)
all 1,065 existing fields reconcile.

**Measured:** dropping the draw's index reddens 4 cases here and 3 builder
cases. Dropping the unnamed member reddens 2 here and 1 builder case. The name
check alone does NOT see the member rule, because a member left on its group's
path spells the group's name. The rect and `/Opt` cases are what hold it.

## DD 3019, 2021-03 capture (`e8y8`)

`dod-dd3019-2021.pdf` is vendored as an `Open` fixture, not an XFA oracle. It is
the `20210318094803` capture of the same URL, fetched **2026-10-23** (CDX digest
`4FHKJKEEZIOY2QV5FGN24AR7VC4XEDC7`, matched). Producer **`Adobe LiveCycle
Designer 11.0`**, AESV2 (`/R 4`, empty user password).

- `dod-dd3019-2021.pdf` — `6b1f5c62a40ac51c80096ad79c07c9c3df33cacf4268b0fbb82b8e9e1bbc9cba` (718,014 bytes)

```bash
curl -o test/fixtures/xfa/dod-dd3019-2021.pdf 'https://web.archive.org/web/20210318094803id_/https://www.esd.whs.mil/Portals/54/Documents/DD/forms/dd/dd3019.pdf'
```

**What it carries:** two encryption dictionaries. The trailer names object 6579.
Object 5706 is an identical, plaintext copy that nothing references. An
encryption dictionary is never encrypted, but we decrypted every object except
the one the trailer named. AES unpadding of 5706's `/O` and `/U` threw, the
object counted as unparseable, and the strict last rung refused the file with
"object 5706 could not be parsed at its xref offset". qpdf 12 finds no errors.
Now an encryption dictionary is recognised by shape and left undecrypted
wherever it appears. The file opens with no recovery: 5 pages and 1,156 fields.
Tests are in `test/stale-encrypt-dict.test.ts`, beside a hand-built fixture that
shows the same rule under rc4 and AES-256.

**What it does NOT cover:** an UNREFERENCED copy only. A second encryption
dictionary that something references would be written encrypted on `Save` (the
write side exempts only the trailer's), and read back undecrypted. No producer
is known to write one.

## DoD DD 3218 (`164g.35`)

US Department of Defense form, a US federal work. Producer and creator, from
its own `/Info`: **`Designer 6.5`**. Fetched from the **Wayback Machine** capture
of `https://www.esd.whs.mil/Portals/54/Documents/DD/forms/dd/dd3218.pdf` at
`20251217064107`, as raw bytes, on **2026-10-20**. Its SHA-1 matches the digest
Wayback's CDX index records for that capture (`BNX7E57DVSKFUBFWLCG2FQE6EHM3QHQG`).
It is the newer of the form's two distinct captures. The older one
(`20250309235419`) showed the same 55 misses and is not vendored.

- `dod-dd3218.pdf` — `586b284548050fe8b78ca98a8e820020307664aad353c9a6ddc573fa2162040b` (323,489 bytes)

```bash
curl -o test/fixtures/xfa/dod-dd3218.pdf 'https://web.archive.org/web/20251217064107id_/https://www.esd.whs.mil/Portals/54/Documents/DD/forms/dd/dd3218.pdf'
```

**What it shows that no other fixture does:** that Adobe lays out in whole
**millipoints**, rounding each measurement on the way in. Its pages are long
`lr-tb` flows of rows with STATED mm heights (`5.398mm` titles, `7.557mm` check
boxes). Each converts to a fraction of a millipoint that Adobe drops and floating
point kept, so the gap grew down every page: 0.0101pt at the first miss, 0.0145pt
at the foot. That put 55 fields past the 0.01 bound.

**The evidence is in the template itself.** Designer's `renderCache.bounds`
processing instructions are integer millipoints. A `190.5mm` draw with
`1.0008mm` side insets is `534326`, that is 540000 − 2 × 2837. And 1.0008mm is
2.83691pt, which ROUNDS to 2837 (truncation gives 2836).

**Measured:** with `measureToPt` rounding to the millipoint, all 331 of DD 3218's
fields land on Adobe's rects. Every other vendored form's worst residual falls to
Adobe's own three-decimal output rounding (0.0005). Before, DD 2952 reached
0.0024 and fw9 0.0007, both inside the old bound. Converting exactly instead
reddens 10 cases. Truncating instead of rounding reddens 12, every real form
among them.

**One residue, unexplained:** six left-captioned Myriad Pro fields of DD 3019
sit exactly 0.001pt right of Adobe. No rule over the measurements fits them, and
the face is not available here (`164g.38`).

## DoD DD 3207 (`164g.34`)

US Department of Defense form, a US federal work. Producer and creator, from
its own `/Info`: **`Designer 6.4`**. Fetched from the **Wayback Machine** capture
of `https://www.esd.whs.mil/Portals/54/Documents/DD/forms/dd/dd3207.pdf` at
`20240625224858`, as raw bytes, on **2026-10-20**. Its SHA-1 matches the digest
Wayback's CDX index records for that capture (`RS4MNMODTQVKDV7UR72OR2H3GU72Y3PA`).
It is the form's only distinct capture.

- `dod-dd3207.pdf` — `d5b5dcbf50d31c143a773cdc7ac3a893c08dac1a7f680cfa6b5d047683da986a` (471,272 bytes)

```bash
curl -o test/fixtures/xfa/dod-dd3207.pdf 'https://web.archive.org/web/20240625224858id_/https://www.esd.whs.mil/Portals/54/Documents/DD/forms/dd/dd3207.pdf'
```

**What it shows that no other fixture does:** a check button beside a LEFT
caption that reserves space. `form1[0].#subform[117].yn[0]` holds `yes` and `no`,
two separate check box fields (the issue's "radio buttons" was a misreading).
Each states `<caption reserve>` with the default left placement, no `hAlign`
and no button size. Adobe draws each 10pt button flush LEFT of its edit region,
beside the caption. 17vo's measured default had put them flush right, because
f1040 and fw9 had no such field and the left-side cases it saw had no caption.
The edit regions are 13.943pt and 49.402pt wide, and the misses were exactly
3.943pt and 39.402pt.

**Measured:** the corpus has three such buttons, DD 3207's two and DD 3019's
`DPL`, and Adobe places all three flush left. 301 caption-less buttons are
flush right and 984 right-captioned ones flush left, across every vendored form.
All 605 of DD 3207's non-signature fields land on Adobe's page and rects. Its 4
signature fields are refused, as every `<signature>` is. Restoring the old
default reddens 3 cases, and dropping the caller's flag reddens 2.

**What it does NOT show:** a left caption that reserves NOTHING, and captions
placed top or bottom. Those stay on the caption-less default, unmeasured.
