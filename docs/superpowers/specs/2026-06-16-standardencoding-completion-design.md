# Complete StandardEncoding High-Range Table — Design

**Issue:** aspose-pdf-foss-for-ts-4m2 (P3, task)
**Date:** 2026-06-16
**Discovered from:** aspose-pdf-foss-for-ts-e37 (Page text extraction)

## Result

`4m2` completed the defined slots in `0xB0..0xFF` in
[`standardEncoding`](../../../src/encoding.ts) using the STD column of
ISO 32000-1:2008 Annex D, Table D.2. The table leaves unassigned codes
undefined. The corresponding glyph names live in `standardEncodingNames`.

The [simple-font reader](../../../README.md#decode-a-standardencoding-font)
uses these values for codes missing from `/ToUnicode` when no recognised
`/Differences` name overrides them. This includes partial Unicode maps.
The range has 39 defined codes and 41 gaps. An omitted `/Encoding` in
unembedded Helvetica currently selects the reader's WinAnsi default
(`8mar`). Use an explicit base when checking this table. Composite fonts
use a separate lookup.

## Defined high codes added by 4m2

| Code | Glyph | Unicode | Code | Glyph | Unicode |
|------|-------|---------|------|-------|---------|
| 0xB1 | endash | 2013 | 0xCA | ring | 02DA |
| 0xB2 | dagger | 2020 | 0xCB | cedilla | 00B8 |
| 0xB3 | daggerdbl | 2021 | 0xCD | hungarumlaut | 02DD |
| 0xB4 | periodcentered | 00B7 | 0xCE | ogonek | 02DB |
| 0xB6 | paragraph | 00B6 | 0xCF | caron | 02C7 |
| 0xB7 | bullet | 2022 | 0xD0 | emdash | 2014 |
| 0xB8 | quotesinglbase | 201A | 0xE1 | AE | 00C6 |
| 0xB9 | quotedblbase | 201E | 0xE3 | ordfeminine | 00AA |
| 0xBA | quotedblright | 201D | 0xE8 | Lslash | 0141 |
| 0xBB | guillemotright | 00BB | 0xE9 | Oslash | 00D8 |
| 0xBC | ellipsis | 2026 | 0xEA | OE | 0152 |
| 0xBD | perthousand | 2030 | 0xEB | ordmasculine | 00BA |
| 0xBF | questiondown | 00BF | 0xF1 | ae | 00E6 |
| 0xC1 | grave | 0060 | 0xF5 | dotlessi | 0131 |
| 0xC2 | acute | 00B4 | 0xF8 | lslash | 0142 |
| 0xC3 | circumflex | 02C6 | 0xF9 | oslash | 00F8 |
| 0xC4 | tilde | 02DC | 0xFA | oe | 0153 |
| 0xC5 | macron | 00AF | 0xFB | germandbls | 00DF |
| 0xC6 | breve | 02D8 | | | |
| 0xC7 | dotaccent | 02D9 | | | |
| 0xC8 | dieresis | 00A8 | | | |

**Intentionally left `undefined`** (not in StandardEncoding): `0xB0, 0xB5, 0xBE,
0xC0, 0xC9, 0xCC, 0xD1–0xE0, 0xE2, 0xE4–0xE7, 0xEC–0xF0, 0xF2–0xF4, 0xF6, 0xF7,
0xFC–0xFF`.

## Testing

The [encoding tests](../../../test/encoding.test.ts) cover these entries.

- `standardEncoding[0xD0] === '—'` (emdash)
- `standardEncoding[0xE1] === 'Æ'` (AE)
- `standardEncoding[0xE9] === 'Ø'` (Oslash)
- `standardEncoding[0xFB] === 'ß'` (germandbls)
- `standardEncoding[0xB7] === '•'` (bullet)
- `standardEncoding[0xB0] === undefined` (undefined slot stays undefined)

Check the [extraction fixtures](../notes/2026-12-17-legacy-fonts-and-functions.md#standardencoding-high-codes)
for all 80 positions and a combined override case. Code `0xB7` takes
its Unicode mapping, `0xD0` takes a difference and `0xE1` uses this table.

## Out of scope

- Glyph-name-driven encoding refactor.
- Symbol / ZapfDingbats encodings, AFM width tables (separate concerns).
