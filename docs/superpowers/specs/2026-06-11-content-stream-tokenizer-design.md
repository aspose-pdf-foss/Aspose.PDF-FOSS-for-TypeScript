# Content-stream tokenizer (operator parser) — Design

> [Compare decoded operators with text extraction](../../../README.md#check-decoded-content-and-searchable-text).
> The parser receives decoded bytes. Page and Form readers resolve
> indirect filters before tokenization (`y9p7`).

Issue: `aspose-pdf-foss-for-ts-6lc` (P2, feature)
Date: 2026-06-11

## Purpose

[`parseContentStream`](../../../README.md#parse-and-serialize-content-streams)
turns decoded bytes into a list of operators and operands. `Page.Contents`
joins the decoded page streams with a newline. Operators can therefore
use operands from the preceding stream in this joined view. A `Do`
remains a resource invocation in the list. The [text walker](2026-06-16-page-text-extraction-design.md#text-state-machine-textts)
parses each stream separately and can lose pending operands (`0eez`).

## Existing building blocks reused

- `src/lexer.ts` `Lexer` already tokenizes content-stream syntax: numbers,
  names, strings (literal + hex), `[` `]` `<<` `>>` delimiters, and `kw`
  keyword tokens (operators land here). Comments (`%`) are skipped.
- `src/serialize.ts` `serializeValue` already re-emits every operand type
  (numbers, names, strings, arrays, dicts).
- `src/types.ts` `PdfObject` is reused directly as the operand type.

We deliberately do **not** reuse `ObjectParser`: its `maybeRef` collapses
`num num R` into an indirect reference. Content streams contain no indirect
references, and `R` is not a content operator, so a dedicated operand reader
keeps semantics correct and avoids needless lookahead.

## Data model

```ts
export interface ContentOp {
  readonly operator: string;        // 'BT', 'Tf', 'Tj', 'TJ', 'Do', 'cm', 'q', ...
  readonly operands: PdfObject[];   // numbers/names/strings/arrays/dicts
  /** Present only when operator === 'BI' (inline image). */
  readonly inlineImage?: { readonly dict: PdfDict; readonly data: Uint8Array };
}
```

An op stream is `ContentOp[]`. Operators with no operands (`BT`, `ET`, `q`,
`Q`, `n`, `W`, `h`, ...) get `operands: []`.

## Parsing and limits

[`ContentLexer`](../../../src/content.ts) counts non-EOF tokens, including
members of containers and operands that never reach an operator.
Arrays and dictionaries also consume nesting depth. `LoadLimits.defaults`
applies unless the caller supplies a policy. A shared mutable counter
lets a walker charge nested streams to the same `maxContentTokens` limit.
Each standalone call starts at zero by default.

- `num` / `name` / `str` token → push the operand value onto the pending list.
- `[` → parse a nested array of operand values (recursively; operands only, no
  ref detection). `<<` → parse a nested dict of operand values.
- `kw` equal to `true` / `false` / `null` → operand value (these are operands,
  not operators), pushed onto the pending list.
- `kw` equal to `BI` → inline-image mode (below).
- any other `kw` → emit `{ operator: kw, operands: pending }`; reset pending.
- `eof` → stop. Trailing operands with no terminating operator (malformed
  input) are dropped.

Unknown operators are preserved verbatim — no semantic validation.

### Inline images

After the `BI` keyword:

1. Read `/Key value` pairs into a `PdfDict` until the `ID` keyword is reached.
   Keys are name tokens; values are ordinary operand values.
2. Skip exactly one whitespace byte after `ID` (the spec-mandated single
   separator). The raw image data begins there.
3. Use `/L` or `/Length` if supplied. Otherwise, for unfiltered stencils
   and recognized DeviceGray, DeviceRGB or DeviceCMYK data, compute
   `ceil(width × components × bits / 8) × height`. Each row is byte-aligned.
4. Accept a nonnegative safe integer length only when `EI` follows the
   predicted payload and any separator whitespace, with whitespace or EOF
   after `EI`. Otherwise scan for a whitespace-delimited `EI` (EOF also
   works after it). An embedded delimiter can fool this fallback.

Emit `{ operator: 'BI', operands: [], inlineImage: { dict, data } }`.

## Serializing — `serializeContentStream(ops: ContentOp[]): Uint8Array`

Reuse `serializeValue`. For each op:

- Regular op: operands joined by a single space, then the operator. Ops are
  separated by `\n`.
- Inline-image op: `BI`, then each `/Key value` pair, then `\nID ` + raw data
  bytes + `\nEI`.

Compare the values in `parseContentStream(serializeContentStream(ops))`
with the parsed operators and operands. Comments, whitespace and string
spelling can change. For example, `[(A) -250 <42>] TJ` becomes
`[(A) -250 (B)] TJ`. The two strings still contain bytes 65 and 66.
The [spacing calculation](2026-06-16-glyph-width-spacing-design.md#text-state-and-inferred-spaces)
happens when the text walker applies the adjustment.

## API surface

The [package entry point](../../../src/index.ts) exports these names.
The optional budget is shown structurally because `ContentTokenBudget`
is internal.

- `parseContentStream(buf: Uint8Array, limits?: LoadLimits, budget?: { tokens: number }): ContentOp[]`
- `serializeContentStream(ops: ContentOp[]): Uint8Array`
- the `ContentOp` interface.

Serializing produces standalone bytes. It leaves the page unchanged.

## Testing — `test/content.test.ts`

- Text block: `BT /F1 24 Tf 100 700 Td (Hello World) Tj ET` → correct
  operators and operands.
- `TJ` array `[(A) -250 (B)] TJ`.
- Matrix `q 1 0 0 1 50 50 cm Q` and XObject `/Im0 Do`.
- Marked content with nested dict: `/Span <</MCID 0>> BDC ... EMC`.
- Hex string operand.
- Inline image BI/ID/EI round-trip, including data bytes that do **not** form a
  whitespace-delimited `EI`.
- Round-trip property: `parse → serialize → parse` preserves operators and
  operands.
- A Flate-compressed page stream yields the expected text operators.
- [Additional checks](../notes/2026-12-19-content-editing.md#check-the-operator-stream)
  cover a delimiter inside raw samples and token accounting.
  [Compare the split cases](../notes/2026-12-19-content-editing.md#split-an-operator-across-streams)
  before using joined operator positions to diagnose missing text.

## Out of scope

- Any semantic interpretation (text positioning, color state, transforms).
- Writing modified content back into a page's `/Contents`. The
  [content editor](../../../src/editcontent.ts) tracks the original streams.
