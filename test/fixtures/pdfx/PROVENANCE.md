# PDF/X test fixtures — provenance

PDF/X files from a third-party producer, here to validate `src/pdfxvalidate.ts`
against bytes this repo did not produce. Four pass the original family-level
checks in `test/pdfx-real.test.ts`. For edition-specific preflight on these
files and on saved converter output, see [historic output checks](HISTORIC-OUTPUT.md).

| Fixture | Level | Identification | `/DestOutputProfile` | `/OutputConditionIdentifier` |
|---|---|---|---|---|
| `ghostscript-x3.pdf` | X-3 | `/Info`, `PDF/X-3:2002` | embedded | `CGATS TR001` |
| `ghostscript-x1a.pdf` | X-1a | `/Info`, `PDF/X-1a:2001` | embedded | `CGATS TR001` |
| `ghostscript-x4.pdf` | X-4 | XMP `pdfxid` | embedded | `CGATS TR001` |
| `ghostscript-x3-registered.pdf` | X-3 | `/Info`, `PDF/X-3:2002` | **absent** | `CGATS TR 001` (registered) |
| `ghostscript-x3-noicc.pdf` | X-3 | `/Info`, `PDF/X-3:2002` | **absent** | `CGATS TR001` (**not** registered) |

## Compare X-3 and X-4 identification

Run the [identification example](../../../README.md#check-pdfx-3-and-pdfx-4-identification)
from the repository root. Both files pass the family check with zero errors.
Check the metadata too, since the reason for each pass differs.

| Fixture | What to inspect | Regression covered |
|---|---|---|
| `ghostscript-x3.pdf` (`34f`, PDF 1.3) | `/Info /GTS_PDFXVersion (PDF/X-3:2002)` and no catalog metadata packet | `'3'` accepts either 2002 or 2003. Requiring XMP or only accepting 2003 rejects this file. |
| `ghostscript-x4.pdf` (`34i`, PDF 1.6) | `GetXmp().pdfxVersion` returns `PDF/X-4`. The file also has an Info declaration. | `'4'` requires the XMP value. This file alone cannot distinguish which declaration the reader used. |

[Producer tests](../../pdfx-real.test.ts) check the packet's absence or
presence. [Identification controls](../../pdfxvalidate.test.ts) isolate the
X-4 rule. Missing or incorrect XMP triggers `PdfxIdentification`, while
omitting the Info version alone leaves identification intact.
Both producer files embed a four-component profile. Use the
[output condition pair](#check-the-output-condition) for the name-only path.

The [independent X-3:2002 preflight](HISTORIC-OUTPUT.md) covers the original
X-3 file. The [callas preflight](#callas-preflight) covers the original
X-4 file and six derived probes.
On 2026-12-25 the SHA-256 values of the five PDFs and four PostScript
files in this checkout matched the table below. This check used the
committed files without regenerating them.

```sh
npm test -- test/pdfx-real.test.ts test/pdfxvalidate.test.ts test/pdfx-historic-validation.test.ts
```

### Change one declaration at a time

Start each row with a fresh copy of the named producer file. Make
the change in memory, then save and reopen the bytes. The table counts
only `PdfxIdentification` findings. A warning leaves `Passed` true on
these inputs. An error makes it false.

| Input and change | Target | Errors | Warnings |
|---|---|---:|---:|
| X-3, unchanged | `'3'` or `'3:2002'` | 0 | 0 |
| X-3, delete `/GTS_PDFXVersion` from Info | `'3'` or `'3:2002'` | 1 | 0 |
| X-3, set XMP to `PDF/X-3:2003` | `'3'` | 0 | 0 |
| Same 2003 XMP, original 2002 Info | `'3:2002'` | 0 | 1 |
| X-3, set XMP to `PDF/X-4` | `'3'` or `'3:2002'` | 0 | 1 |
| X-4, delete `/GTS_PDFXVersion` from Info | `'4'` | 0 | 0 |
| X-4, clear the XMP version or set it to `PDF/X-3:2003` | `'4'` | 1 | 0 |

Use `doc.SetXmp({ pdfxVersion: value })` with a string or `null`.
For the Info control, resolve `doc.trailer.get('Info')` in the test
harness and delete only `GTS_PDFXVersion` from that dictionary. Keep
the output intent, page boxes and other Info fields intact. For a
separate failure with intact identification, [change the sheet size](../../../README.md#check-pdfx-after-changing-page-boundaries).

### Check the XMP namespace

In the X-4 file, compare `GetXmp().pdfxVersion` with
`GetXmpValue('http://www.npes.org/pdfx/ns/id/', 'GTS_PDFXVersion')?.asText()`.
The original returns `PDF/X-4` through both paths. For each control,
edit a fresh byte copy of the uncompressed XMP packet, keeping its
length and the Info declaration unchanged.

| Change inside the XMP description | Typed lookup by URI | `GetXmp().pdfxVersion` | `ValidatePdfX('4')` |
|---|---|---|---|
| Replace `pdfxid` with `pressx` in both the binding and the property | `PDF/X-4` | `undefined` | One identification error |
| Keep `pdfxid` and replace `npes.org` with `fake.org` in the binding | `undefined` | `PDF/X-4` | Pass |

The [XML namespace rules](https://www.w3.org/TR/xml-names/#ns-qualnames)
identify the property by its namespace and local name. The
[metadata reader](../../../src/xmp.ts) and [validator](../../../src/pdfxvalidate.ts)
currently depend on the prefix (`r1ey`). The alias also hides the X-3
warning for an XMP version of `PDF/X-4`. These results describe local
library checks. The external reports below cover other inputs.

## Check the X-1a declaration

The `-dPDFX=1` run added in `1cad5feb` (`ww8`) gives us a producer
example of the single-key 2001 spelling. Run the [two checks](../../../README.md#check-a-pdfx-1a-declaration)
on `ghostscript-x1a.pdf` before conversion. Its header is `%PDF-1.3`,
its intent embeds a CMYK profile and there is no XMP packet.

| Check on the original file | Expected result |
|---|---|
| Read `/Info` directly | `/GTS_PDFXVersion (PDF/X-1a:2001)` alone |
| `ValidatePdfX('1a')` | `Passed` is true and `Errors` is empty |
| `ValidatePdfX('1a:2001')` | Two `PdfxIdentification` errors for the version spelling and missing conformance key |

The [family tests](../../pdfx-real.test.ts) read the stored string
independently of the validator. The [edition tests](../../pdfx-historic-validation.test.ts)
also exercise the two-key form, which passes both selectors. Conversion
to `'1a:2001'` writes `/GTS_PDFXVersion (PDF/X-1:2001)` and
`/GTS_PDFXConformance (PDF/X-1a:2001)`. Compare the [saved output](HISTORIC-OUTPUT.md)
with the original when reading the independent preflight results.

Run [both conversions](../../../README.md#compare-the-two-x-1a-conversion-targets)
on fresh copies. Compare the first eight saved bytes, `GetMetadata().custom`
and `GetXmp().pdfxVersion`. The following are library results on
`c9294956`. The external preflight record covers its own saved files.

| Input or conversion | Header | Info version | Info conformance | XMP version |
|---|---|---|---|---|
| Original | `%PDF-1.3` | `PDF/X-1a:2001` | Absent | Absent |
| `'1a'` | `%PDF-1.4` | `PDF/X-1a:2003` | Absent | `PDF/X-1a:2003` |
| `'1a:2001'` | `%PDF-1.3` | `PDF/X-1:2001` | `PDF/X-1a:2001` | Absent |

### Check a flattened review mark

On separate copies of `ghostscript-x1a.pdf`, add each of the
[four text marks](../../../README.md#mark-up-text-on-a-page) to page 1
with `quads: [70, 725, 180, 725, 70, 690, 180, 690]`. Use the defaults.
Check `ValidatePdfX('1a').Errors` before and after `FlattenAnnotations()`.
Use a full classic save and reopen for the last two rows.

| State | Findings on `58f1da63` |
|---|---|
| Original | None |
| Any live mark here | `Annotations` for overlap with the print area |
| Flattened underline, strikeout or squiggly | `FontEmbedded`, `ProhibitedColor` and `ColorWithoutIntent` |
| Flattened highlight | The same three plus two `Transparency` findings |

For `lbs4` inspect the generated `/AP /N`. The path drawing has no
`Tf` operator, but its resources include unembedded Helvetica. In a
test copy, omitting only that drawing's unused `/Font` entry before
flattening removed `FontEmbedded` and left the full scale-1 raster
unchanged in all four cases. The colour and transparency findings
remained. This comparison uses the library validator on edited copies.

### Check a previous conformance value

For `yw4x`, start with `ghostscript-x1a.pdf`, convert to `'1a:2001'` and
call `doc.SetMetadata({ custom: { GTS_PDFXConformance: 'PDF/X-1a:2001 ' } })`.
Leave one ASCII space after `2001`. Save with `incremental: false` and
`compressed: false`, reopen and convert to `'4'`. Save the same way
and reopen again.

The conversion reports `passed: true` and `ValidatePdfX('4').Passed`
is true. XMP identifies PDF/X-4. Inspect the old Info key with
`JSON.stringify(saved.GetMetadata().custom.GTS_PDFXConformance)`
to see the trailing space. The stale declaration also survives a
switch to `'1a'` or `'3'`. Without the space all three conversions
remove the key. This control modifies a copy of the fixture. The
original Ghostscript output has no conformance key.

## Check the output condition

The last two fixtures exercise the name check added to the test suite
in `1cad5feb` (`zud`). Run the [README check](../../../README.md#choose-a-pdfx-output-condition)
with each selector on the original files. Count only `OutputIntent` errors.

| X-3 input | `'3'` | `'3:2002'` | What the result checks |
|---|---:|---:|---|
| `ghostscript-x3-registered.pdf` | 0 | 0 | A profile-free intent can use `CGATS TR 001`, the default for a new name-based intent. |
| `ghostscript-x3-noicc.pdf` | 1 | 1 | The family check rejects `CGATS TR001` as unregistered. The edition check requires an embedded profile for this condition. |
| `ghostscript-x3.pdf` | 0 | 0 | An embedded profile bypasses this name check for `'3'`. This file alone cannot test either spelling. |

Use the [side-by-side script](../../../README.md#compare-the-pdfx-3-family-and-edition-checks)
before converting the inputs. To isolate the registry URL or an indirect
ICC filter, [change a copy of one sample](../../../docs/superpowers/notes/2026-12-18-standards-and-document-properties.md#isolate-registry-metadata-and-profile-decoding).
Those variants are local checks. The independent preflight results below
apply to the original files.

```sh
npm test -- test/pdfx-real.test.ts test/pdfxvalidate.test.ts test/pdfxconvert.test.ts
npm test -- test/pdfx-historic-validation.test.ts test/pdfx-historic-oracle.test.ts
```

The [validator](../../../src/pdfxvalidate.ts) uses a local transcription
of the registry. The family targets `'1a'`, `'3'` and `'4'` accept three
additional producer spellings for compatibility. Those aliases do not
expand the historic registry list. The `'4p'` selector requires an
external profile reference with a file specification if no profile is
embedded. Historic targets also check registered names against
`/RegistryName`, even with a profile. For independent preflight results,
see the [X-3 profile comparison](HISTORIC-OUTPUT.md#profile-free-x-3-inputs)
and [callas report details](#callas-preflight).

The [synthetic builder](../../helpers/build-pdfx-pdf.ts) exercises
individual rules. The Ghostscript files also test assumptions that the
builder and validator might share.

The X-3 file found two real over-enforcement defects on its first run (see
"Outcome"). The later additions found none in our code — but the no-profile pair
found one in the **producer's**, and settled a registry question we had been
guessing at (see "The `CGATS TR001` finding").

---

## Check registered names

The 2026-07-21 transcription in [pdfxvalidate.ts](../../../src/pdfxvalidate.ts)
matches all 56 reference names in the [ICC CMYK registry](https://registry.color.org/cmyk-registry/)
when rechecked on 2026-12-28 (`h1h`). To refresh it, compare the reference
names with `REGISTERED_CONDITIONS` in both directions. Preserve case,
spaces and underscores. Exclude the three family compatibility names.

| Group | Count | Identifiers |
|---|---:|---|
| CGATS | 12 | `CGATS TR ` followed by `001`, `002`, `003`, `005` or `006`, plus `CGATS21-2-CRPC1` through `CGATS21-2-CRPC7` |
| FOGRA | 28 | `FOGRA27` through `FOGRA54` |
| APTEC | 8 | `APTEC_CTV_3` through `APTEC_CTV_8`, `APTEC Coated CardBoard` and `APTEC CCNB` |
| Other | 8 | `IFRA26`, `JC200103`, `JC200104`, `JCN2002`, `JCW2003`, `JCS2011`, `EUROSB104` and `EUROSB204` |

The [builder tests](../../pdfxvalidate.test.ts) cover the 22 names missed
by the first transcription. [Check each selector](../../../docs/superpowers/notes/2026-12-18-standards-and-document-properties.md#preserve-the-requested-printing-condition)
and verify the saved identifier separately from the validation result.

## The files

**Producer:** GPL Ghostscript 10.07.1 (2026-05-19), AGPLv3, via its own `-dPDFX`
path. Installed one-off from the Artifex release
[`gs10071`](https://github.com/ArtifexSoftware/ghostpdl-downloads/releases/tag/gs10071)
(`gs10071w64.exe`, SHA-256
`3a4c28d0aac47aa7cccd35a5932c55110376e9dbd966898dde388b7faba444a4`, verified
against the release's `SHA512SUMS` and Authenticode-signed by "Artifex Software,
Inc."). Not a dev dependency — running the suite needs nothing but these bytes.

The PDF/X definition file is Ghostscript's own `lib/PDFX_def.ps`, committed here
as `pdfx-fixture-def.ps` with **one line changed**, the profile path:

```diff
-/ICCProfile (ISO Coated sb.icc) def  % Customize or remove.
+/ICCProfile (default_cmyk.icc) def  % Customize or remove.
```

Every line their file marks "Must be so (the standard requires)" —
`GTS_PDFXVersion`, `/S /GTS_PDFX`, `/RegistryName` — is left exactly as Artifex
ships it. That is the whole point: the fixture must reflect Artifex's reading of
ISO 15930, not ours.

`/OutputConditionIdentifier (CGATS TR001)` is also left as shipped in this base
file, though it is marked `% Customize` rather than "Must be so" — and it turns
out to be wrong. See "The `CGATS TR001` finding".

The same file drives all three levels: it branches on the `PDFX` value and
writes the matching `GTS_PDFXVersion` (`PDF/X-1a:2001`, `PDF/X-3:2002`,
`PDF/X-4`), so `-dPDFX=1|3|4` selects the level with no further edits.

Two derived definition files exist for the registered-name pair. Both drop the
`/ICCProfile` line — the emission of `/DestOutputProfile` is guarded by
`currentdict /ICCProfile known`, so removing it is Artifex's own documented
"Customize or remove" path to an output intent with no embedded profile:

- **`pdfx-fixture-def-noicc.ps`** — `/ICCProfile` line replaced by a comment,
  nothing else touched. Retains Artifex's `CGATS TR001`.
- **`pdfx-fixture-def-registered.ps`** — the above, plus the identifier
  corrected to `CGATS TR 001`. That line is marked `% Customize` in Artifex's
  file, not "Must be so", so editing it stays inside the intended surface.

| File | Bytes | SHA-256 |
|---|---|---|
| `input.ps` (producer input) | 669 | `6354933a23ff550fc77697854266be4a13bdd6f4eb545be844b6ba31b7e178b7` |
| `pdfx-fixture-def.ps` (producer input) | 4,727 | `fdcc1d54275d3eebf8192b0f5ad78b720925d560d3ee3c53fe58e83030bb2afc` |
| `pdfx-fixture-def-noicc.ps` (producer input) | 4,745 | `23a07e7445cd382e2a8959fdf6dd4b68c2ad25124663212a654dd85f8d01982b` |
| `pdfx-fixture-def-registered.ps` (producer input) | 4,746 | `56b82ab9e036978232e7f6639f36475fd3e3f3dd95281d62bb374bdbee225493` |
| `default_cmyk.icc` (producer input, **not committed**) | 187,484 | `8472fa1493a024b800b67dee9424835ec0c41ab79490200ae8ec4a689fd1b9a9` |
| `ghostscript-x3.pdf` (producer output) | 147,005 | `a00df038e55cf471b9324e1565f7f6b1c7f61b89e996b6897e4165479672b016` |
| `ghostscript-x1a.pdf` (producer output) | 146,983 | `f3f121f543360bea6dc3bdc8c90f8503935e66a186f9798adf1901f9c1919514` |
| `ghostscript-x4.pdf` (producer output) | 147,528 | `5be8b9d6456df361e75e426bdb9e352d4759cee8234acc0d0d35aefae332eb84` |
| `ghostscript-x3-registered.pdf` (producer output) | 7,496 | `3bcb080319e2b42f9f99ca215ba85b418c2ab45f947b458f797621dd0d22472b` |
| `ghostscript-x3-noicc.pdf` (producer output) | 7,495 | `d55e41f5a6798ee308659901967d01f2908509d22648a8c6e11617aab478cd28` |

The two no-profile files are ~7 KB rather than ~147 KB for exactly the reason
they exist: no 187 KB ICC stream.

`default_cmyk.icc` is Ghostscript's own bundled profile
(`iccprofiles/default_cmyk.icc`), referenced by hash rather than vendored — it
arrives with any Ghostscript install and is 187 KB.

### Command

```sh
# The three profile-carrying fixtures. -dPDFX=3 is what -dPDFX alone defaults to.
for lvl in 1:x1a 3:x3 4:x4; do
  gs -dPDFX=${lvl%%:*} -dBATCH -dNOPAUSE \
     -sColorConversionStrategy=CMYK \
     -sDEVICE=pdfwrite \
     --permit-file-read=default_cmyk.icc \
     -sOutputFile=ghostscript-${lvl##*:}.pdf \
     pdfx-fixture-def.ps input.ps
done

# The registered-name pair. No ICC profile is read, so no --permit-file-read.
gs -dPDFX=3 -dBATCH -dNOPAUSE -sColorConversionStrategy=CMYK -sDEVICE=pdfwrite \
   -sOutputFile=ghostscript-x3-registered.pdf pdfx-fixture-def-registered.ps input.ps
gs -dPDFX=3 -dBATCH -dNOPAUSE -sColorConversionStrategy=CMYK -sDEVICE=pdfwrite \
   -sOutputFile=ghostscript-x3-noicc.pdf pdfx-fixture-def-noicc.ps input.ps
```

Two invocation details cost time and are recorded so the next person skips them:

- **The definition file must not be named `PDFX_def.ps`.** Ghostscript resolves a
  bare filename through its own lib search path, so it silently loads
  `<gs>/lib/PDFX_def.ps` and ignores the edited copy in the working directory —
  including when the argument is written `./PDFX_def.ps`. The rename to
  `pdfx-fixture-def.ps` is what makes the customization take effect. A run that
  hits this fails with `invalidfileaccess` on `(ISO Coated sb.icc)`, which reads
  like a permissions problem and is not.
- **`--permit-file-read` is required.** SAFER is default since 9.50, so reading
  the ICC profile is blocked without it.

### What the fixtures actually contain

Read from the files themselves, not assumed. Common to all five: one
`/S /GTS_PDFX` output intent with `/RegistryName (http://www.color.org)`;
`/MediaBox`, `/TrimBox` and `/BleedBox`; 2 embedded fonts (`FontFile`, from the
NimbusSans / NimbusRoman substitutes); DeviceCMYK fill and stroke plus a
DeviceGray wedge; and no live transparency, optional content, embedded files or
`JPXDecode` imagery.

| | `x3` | `x1a` | `x4` | `x3-registered` | `x3-noicc` |
|---|---|---|---|---|---|
| header | `%PDF-1.3` | `%PDF-1.3` | `%PDF-1.6` | `%PDF-1.3` | `%PDF-1.3` |
| `/Info /GTS_PDFXVersion` | `PDF/X-3:2002` | `PDF/X-1a:2001` | `PDF/X-4` | `PDF/X-3:2002` | `PDF/X-3:2002` |
| XMP `/Root /Metadata` | absent | absent | **present** | absent | absent |
| `/DestOutputProfile` | ICC, `/N 4` | ICC, `/N 4` | ICC, `/N 4` | absent | absent |
| `/OutputConditionIdentifier` | `CGATS TR001` | `CGATS TR001` | `CGATS TR001` | `CGATS TR 001` | `CGATS TR001` |
| Family `ValidatePdfX` verdict | passes | passes | passes | passes | **1 error** |

The X-1a and X-3 headers sit under the 1.4 legacy ceiling. X-4 is `%PDF-1.6`,
which is correct — ISO 15930-7 is built on PDF 1.6 and the 1.4 cap is a
legacy-level rule (`isLegacy`), not a PDF/X-wide one.

---

## Outcome — the original X-3 fixture

Unlike the font and JPEG fixtures, this one **did** expose correctness defects —
both in the direction the issue predicted (over-enforcement), and both in
`identificationRule`:

**1. XMP `pdfxid` was required at every level.** The rule demanded a
`/Root /Metadata` packet unconditionally and cited *ISO 15930-7 §6.2* — the
PDF/X-**4** standard — while validating X-3. XMP-based identification is X-4's
mechanism; X-1a and X-3 identify through the `/Info /GTS_PDFXVersion` key
(ISO 15930-1/-4 and -3/-6). Ghostscript's X-3 output has no XMP at all and is
conformant. The rule now splits by level, and an XMP packet that contradicts
`/Info` at a legacy level is a **warning**, not an error, per the design's
"downgrade rather than remove" guidance.

**2. Only one identification vintage was accepted.** `xVersionString('3')`
returns `PDF/X-3:2003` (ISO 15930-6), but ISO 15930-3:2002 defines
`PDF/X-3:2002` and both identify PDF/X-3. Ghostscript writes the 2002 string —
its own `PDFX_def.ps` marks that line "Must be so (the standard requires)". The
family check accepts Ghostscript's single-key X-1a spelling too. Unqualified
conversion writes 2003 output. See [the dated target](#check-the-x-1a-declaration)
for the separate 2001 declaration.

Defect 2 was **masked** by defect 1: the early return on missing XMP meant the
`/Info` string was never compared at all. Fixing the first is what surfaced the
second.

### Verified load-bearing, not merely green

Per the rule in `CLAUDE.md`, each assertion was confirmed by breaking the code
path it covers and watching the suite go red:

| Mutation to `src/pdfxvalidate.ts` | Result |
|---|---|
| `xVersionStrings('3')` drops `'PDF/X-3:2002'` | caught — 2 tests fail |
| `identificationRule` legacy branch disabled (falls through to the X-4 path) | caught — 2 tests fail |
| `xVersionStrings('1a')` drops `'PDF/X-1a:2001'` | caught — 1 test fails |
| `xVersionStrings('4')` returns `'PDF/X-9'` | caught — 2 tests fail |
| `REGISTERED_CONDITIONS` drops `'CGATS TR 001'` | caught — 1 test fails |

The X-1a mutation fails one test rather than two because the vintage-string
assertion reads the raw `/Info` bytes and never enters the validator; only the
conformance test moves. That is the intended split.

---

## The `CGATS TR001` finding

The issue that prompted the no-profile pair (`zud`) predicted a **false
positive**: that `REGISTERED_CONDITIONS` was a too-narrow hand-written subset,
and that Ghostscript writing `CGATS TR001` where we list `CGATS TR 001` meant
our set needed widening. The check went the other way.

The [ICC CMYK characterization data registry](https://registry.color.org/cmyk-registry/)
lists the reference name **`CGATS TR 001`, with the space**, alongside
`CGATS TR 002/003/005/006` in the same form. `CGATS TR001` is not a registered
name. Our set is right; **Ghostscript's shipped `PDFX_def.ps` sample writes an
unregistered identifier**, and every file produced from it unedited inherits
that.

The [profile-free comparison](#check-the-output-condition) guards both
spellings. The change added fixtures and tests and kept the existing match
rule. The later registry refresh (`h1h`) added other names separately.

Qoppa jPDFPreflight reports color/intent errors on both profile-free X-3
files. [callas pdfToolbox](#callas-preflight) reports no findings on
either file. Neither tool distinguishes the two spellings in this pair.

---

## X-4 embedded files and JPEG 2000

**Standards check (q7v, 2026-12-21).** The basis is
[ISO 15930-7:2010](https://www.iso.org/standard/55843.html), pp. 12–13,
18 and 20. The results below come from the library.

- Section 6.7 requires embedded data in file specifications. Check for an
  `/EF` dictionary with a stream in a file slot. Check the name tree and
  annotation `/FS` even if `/Type` is absent, then other reachable
  `/Type /Filespec` dictionaries. Keep the X-4p output profile reference
  separate. Section 6.17 places ordinary file annotations outside the
  bleed box, falling back to the trim or art box.
- Section 6.8 permits `/JPXDecode` and excludes `/LZWDecode` and `/Crypt`.
  Section 6.27 requires a JPX baseline container with further restrictions.
  The validator checks the signature, image header, codestream start,
  colour descriptions and channel count. It rejects enumerated CIEJab
  (19) and allows CMYK (12). Full JPX baseline feature and bitstream
  conformance remain outside this check.

Run `npm test -- test/pdfx4-preflight.test.ts test/pdfxvalidate.test.ts test/pdfxconvert.test.ts`.
The [probes](../../helpers/pdfx4-probes.ts) start with `ghostscript-x4.pdf`
and extend the media box to the left on every copy. The annotation
occupies only this new margin. The two images paint the same 16 × 16
gray ramp using the same codestream. Both decode to the reference
pixels. Removing the container changes the validation result.

| Generated PDF | Difference from control | `ValidatePdfX('4')` | SHA-256 |
|---|---|---|---|
| control.pdf | Common rewrite | Pass | `b237f4b36be7c9a442085850b1b4c026796d2743bd2845de2f9a294afedd57c9` |
| catalog.pdf | Name tree only | Pass | `a40d920d8df17404b6b9c2c4e9e0d1e6b8e3f8883968f8b709a5fc44599e68df` |
| annotation.pdf | File annotation only | Pass | `7743d1cb06d6a69e0582a47b0a02ed2389b5baba954c0c1703b7f3c4ad0a06ad` |
| external.pdf | Catalog case without `/EF` | EmbeddedFiles | `813417bfd313f67b85db41a31cce03f5ba27873be24625b24b591ee351a0cea0` |
| jp2.pdf | Boxed JPEG 2000 | Pass | `ce4aa558b19a1a8c94b81a1356e9621ffcc8b785c1408984c5ae9090d75c962c` |
| bare.pdf | Raw codestream | JPEG2000 | `b473d512437d9d82968f8a77c9da02843fef078156a6f3848ecd1e6ce896a589` |

Generate the six inputs and print their hashes from the repository root.

```powershell
node --import tsx scripts/gen-pdfx4-probes.ts "$env:TEMP\q7v"
```

All six passed `qpdf --check` for syntax.

To isolate the effect of document properties, [repeat the library checks
after clearing Info or XMP](../../../docs/superpowers/notes/2026-12-18-standards-and-document-properties.md#clear-metadata-on-a-print-copy)
on fresh copies. These edits change the file hashes. Use the original
probes for the callas comparison below.

## callas preflight

On 2026-12-22, **callas pdfToolbox CLI 17.1.692 (x64)** reported zero
errors, warnings, informational findings or corrections on every input
below (`dstx`). Each run exited with code 0 and an empty XML `<results>`.
The SHA-256 values matched the [six probes](#x-4-embedded-files-and-jpeg-2000)
and the [original files](#the-files).

| Profile | Input | Change in callas findings | Library comparison |
|---|---|---|---|
| Verify compliance with PDF/X-4 | `control.pdf` (run first) | Zero findings at baseline | Pass |
| X-4 | `catalog.pdf`, `annotation.pdf` | None for either attachment location | Both pass |
| X-4 | `external.pdf` | None when removing `/EF` from the catalog case | One `EmbeddedFiles` error |
| X-4 | `jp2.pdf`, `bare.pdf` | None for either image | JP2 passes. The bare codestream gives one `JPEG2000` error |
| X-4 | `ghostscript-x4.pdf` | None for the unmodified source | Pass |
| Verify compliance with PDF/X-3 | `ghostscript-x3-registered.pdf`, `ghostscript-x3-noicc.pdf` | No shared intent error and no spelling-specific finding | Only `CGATS TR001` gives one `OutputIntent` error with `'3'` |

Both image reports list a 16 × 16 JPX image. The X-3 reports preserve
the different identifiers and the same registry URL. Even replacing
`CGATS TR 001` with `XGATS TR 001` in a temporary copy gave zero callas
findings. These results cannot establish registry membership, embedded
file data or a JPX container. The library checks those properties separately.

**Negative controls.** In copies of `control.pdf` and
`ghostscript-x3-registered.pdf`, change the sole `/OutputIntents` key to
`/XutputIntents` without moving any bytes. Each corresponding profile
then reported exactly one error, `OutputIntent for PDF/X missing` (exit 3).

### Reproduce the callas checks

Use the 2026-04-02 profiles in Desktop 17.1 build 692's `etc/Standards.kfp`
(SHA-256 `ead8a4c4a17d856fb2a1a8b132c36e587fd0e5f125ed67b7dd9aa5be9353a932`).
The older standalone profiles bundled with the CLI omit the explicit
syntax check. For each run, keep one unmodified `<profile>` in
`<profiles>` and empty the other package lists, retaining the package
`<id3>`. Neither profile references a rule set or fixup set. Copying
the full resource lists makes the CLI request unrelated colour files.

| Selected profile name in the XML | Single-profile file | SHA-256 used here |
|---|---|---|
| `P_6_VerifycompliancewithPDFX4` | `Check-X4.kfpx` | `15915cc6b4553cf83cd7667fa81854dd5ec4405129324840cd7fc4726939197f` |
| `P_6_VerifycompliancewithPDFX3` | `Check-X3.kfpx` | `54daea94a1fb37d537ec0e351a31fc2476ab6b1dd3d92509d6704ae2bae18f53` |

Run this optional check from the repository root in PowerShell with an
activated CLI. The test suite runs without callas. This extraction uses
the indentation of the specific Desktop library above. It writes only
temporary copies. Compare the printed hashes with the tables before
continuing.

```powershell
$tool = "$env:ProgramFiles\callas pdfToolbox Server 17\cli\pdfToolbox.exe"
$library = "$env:ProgramFiles\callas pdfToolbox 17\etc\Standards.kfp"
$out = Join-Path $env:TEMP ("pdfx-" + [guid]::NewGuid())
node --import tsx scripts/gen-pdfx4-probes.ts $out
if ($LASTEXITCODE -ne 0) { throw 'Probe generation failed' }

$xml = [IO.File]::ReadAllText($library)
$profiles = [regex]::Matches($xml, '(?s)<profile>.*?</profile>')
foreach ($n in 4, 3) {
  $name = "P_6_VerifycompliancewithPDFX$n"
  $match = @($profiles | Where-Object { $_.Value.Contains("<name>$name</name>") })
  if ($match.Count -ne 1) { throw "Expected one $name" }
  $single = [regex]::Replace($xml, '(?ms)^\t\t<(\w+)>\r?\n.*?^\t\t</\1>', {
    param($m)
    $tag = $m.Groups[1].Value
    $body = if ($tag -eq 'profiles') { "`t`t`t" + $match[0].Value + "`n" }
    "`t`t<$tag>`n$body`t`t</$tag>"
  })
  $path = Join-Path $out "Check-X$n.kfpx"
  [IO.File]::WriteAllText($path, $single)
  Get-FileHash $path | Format-List Path, Hash
}
```

In the same shell, run the control first, then the remaining inputs.
The script stops on any nonzero exit so a failed run cannot look like
a clean preflight. Inspect the XML in `$out`. Count hits under `results`.
The rule descriptions in `profile_info` appear even on a clean file.

```powershell
function Invoke-PdfxCheck($pdf, $n) {
  $profile = Join-Path $out "Check-X$n.kfpx"
  $report = Join-Path $out ([IO.Path]::GetFileNameWithoutExtension($pdf) + '.xml')
  & $tool --analyze --noprogress "--report=XML,PATH=$report" $profile $pdf
  if ($LASTEXITCODE -ne 0) { throw "Check exit $LASTEXITCODE for $pdf" }
  $result = ([xml][IO.File]::ReadAllText($report)).report
  if ($result.profile_info.profile_name -ne "Verify compliance with PDF/X-$n") {
    throw "Unexpected profile for $pdf"
  }
}
foreach ($probe in 'control', 'catalog', 'annotation', 'external', 'jp2', 'bare') {
  Invoke-PdfxCheck "$out\$probe.pdf" 4
}
$fixtures = (Resolve-Path test/fixtures/pdfx).Path
Invoke-PdfxCheck "$fixtures\ghostscript-x4.pdf" 4
Invoke-PdfxCheck "$fixtures\ghostscript-x3-registered.pdf" 3
Invoke-PdfxCheck "$fixtures\ghostscript-x3-noicc.pdf" 3
```

Run the [negative controls](#callas-preflight) separately. Expect exit 3
and one hit for each missing intent. An activation or profile loading
error gives no verdict on the PDF.

## Not covered

All five original files come from the same one-page Ghostscript job.
The derived probes and independent checks leave these limits.

- **X-4 feature coverage.** The original file has no live transparency,
  optional content, attachments or JPEG 2000. The [derived probes](#x-4-embedded-files-and-jpeg-2000)
  add the last two features separately.
- **X-4p.** Only builder tests exercise the external profile reference.
- **Registry coverage.** Only `CGATS TR 001` has a profile-free producer
  fixture with a registered spelling here. The [56-name comparison](#check-registered-names)
  is a point-in-time check. A new registry entry needs a local update.
- **Producer diversity.** Everything here is Ghostscript. A second producer
  (Acrobat Distiller, callas) would be worth more than a sixth Ghostscript file
  — a shared-convention bug in Artifex's reading of ISO 15930 is invisible to
  all five of these at once, and the `CGATS TR001` finding shows Artifex's
  sample is not infallible.
- **X-4 preflight coverage.** The [callas checks](#callas-preflight) did
  not flag a missing `/EF` or a bare JPEG 2000 codestream. The tests for
  both rely on the standards analysis above.

## Licence

All five PDFs embed subsets of NimbusSans and NimbusRoman, URW base35 under
AGPLv3 + font exception — the same grant already covering the URW faces in
`fonts/` (`fonts/LICENSE-URW-AGPL.txt`). The three `pdfx-fixture-def*.ps` files
are one- and two-line modifications of a Ghostscript AGPLv3 sample file.

`package.json` declares `files: ["dist"]`, so nothing under `test/` enters the
published tarball.
