# Linearization (Fast Web View) — design

> For `cu8`, [check the version and page count](../notes/2026-12-24-fast-web-view.md#check-the-version-and-page-count)
> independently. [The tagged flow example](../notes/2026-12-24-fast-web-view.md#check-a-paginated-flow)
> compares both layouts after automatic pagination.

> `9g8` added automatic compression of the primary hints. See [object packing
> and hint streams](../notes/2026-12-17-secure-input-trust-and-output.md#object-packing-and-hint-streams)
> for the distinction from `compressed: true` (`9vv`).
> `9w91.1` added section-local packing. [Compare all four saves](../notes/2026-12-17-secure-input-trust-and-output.md#compare-the-four-full-saves)
> on the same input to measure the cost of the extra stream headers.

**Date:** 2026-06-29
**Status:** Implemented (`cu8`). [Current checks](../notes/2026-12-24-fast-web-view.md) cover both layouts and the primary hints.
**Scope:** Add linearized ("Fast Web View") output as a `Save` option, per
ISO 32000-1 Annex F.

## Context

The library opens a PDF into an in-memory object model, lets callers mutate it,
and serializes a fresh, compactly-renumbered document on `Save`
([serializer.ts](../../../src/serializer.ts)). `serializeDocument` runs a
mark-sweep `planDocument` (renumber 1..N reachable from `/Root`+`/Info`), then
writes header → objects (recording offsets) → cross-reference → trailer. Three
variants share that `Plan`: classic xref table (default), compressed
(cross-reference stream + object streams, `Save({ compressed: true })`), and
encrypted forms of each.

A normal rewrite drops Fast Web View. A linearized rewrite places the
parameter dictionary first, followed by two linked cross-reference
sections with the hint stream and page objects between them. The viewer
can load the first page before downloading the whole document.

## Goals

1. `Save({ linearized: true })` emits a conformant linearized PDF (classic xref,
   unencrypted) that `qpdf --check` reports as "File is linearized" with no
   warnings or errors.
2. The `Document.IsLinearized` getter detects a marker on the opened input.
3. The exported `verifyLinearization(bytes)` checks header fields, offsets,
   references and the two primary hint tables. Use qpdf independently.

## Output scope

The initial design covered classic tables. `9w91.1` added section-local
object packing and cross-reference streams. Either layout requires
plaintext and a full rewrite. The writer emits page-offset and
shared-object hints. It omits thumbnail, outline, thread,
named-destination and interactive-form hints.

## Approach

[serializer.ts](../../../src/serializer.ts) selects `serializeLinearizedSteps`.
[linearize.ts](../../../src/linearize.ts) uses `planLocalSteps` to copy
inherited attributes onto the output leaves and renumber reachable
objects. The live page tree retains its inheritance.

### Algorithm phases

1. **Partition** the planned objects into a *first-page set* and a *remainder*
   (see "Object partitioning").
2. **Pack and renumber.** With `compressed: true`, group eligible objects
   within each section before assigning final numbers. Place member
   numbers after physical objects in each range so the hint tables
   describe contiguous groups of bytes.
3. **Serialize object bodies** using the final references. Each object
   stream records member offsets relative to `/First` and uses Flate.
   The two cross-reference streams use unfiltered seven-byte rows
   (`/W [1 4 2]`) so offset changes preserve their lengths.
4. **Lay out** in Annex F order, computing every byte offset:

   ```
   %PDF-x.y header
   {linearization parameter dictionary}      (obj)
   xref            <- first-page cross-reference section + trailer (/Prev = main xref)
   {primary hint stream}                      (obj, referenced by /H)
   {document-level objects, then page 1 and its dependencies}
   {remainder objects}
   xref            <- main cross-reference section + trailer
   startxref <offset-of-first-page-xref>
   %%EOF
   ```

5. **Backfill** the computed numbers into fixed-width placeholders (see "Offset
   resolution").

Rejected alternative: extending `serializer.ts` in place. Linearization is large
and self-contained; a separate module keeps each file focused and testable.

Fixed-width tokens keep byte positions stable during backfill.
When Flate compression changes the hint length, reserve padding and
repeat measurement if the encoded stream outgrows its reservation.

## Object partitioning

`partitionForLinearization` tests reachability and shared dependencies.
The writer uses `computeLinearLayout` for physical placement.

- The catalog and internal page-tree nodes precede the first page block.
- Each page block starts with its page dictionary. Resources used on
  page one stay in its block even if later pages reuse them.
- Objects shared only among later pages follow the private blocks.
  Remaining reachable objects follow that shared section.
- The shared-object table lists the first page block and the later
  shared section. The first page itself lists no shared references.
  Compressed output counts physical containers after packing.

## Offset resolution & hint stream

`/L` is the final byte length. `/H` holds the offset and span of the
primary hint object. `/E` is the byte position after page one's block.
`/T` locates the first main cross-reference entry or the main stream
object. These fields use ten-digit tokens. `/O` and `/N` are the
first page object number and page count, known before layout.

The page-offset table records page lengths, object counts and references
to the shared-object table. `/S` indexes the second table in the decoded
stream. The writer subtracts `/H[1]` from the first page offset and
the first later shared offset when present. Growing the hint stream
moves both targets by the same amount, keeping the encoded offsets
stable. `/Length` covers the payload including any zero padding.
[Automatic hint compression](../notes/2026-12-17-secure-input-trust-and-output.md#object-packing-and-hint-streams)
is independent of the `compressed` option.

## Public API

`Document.Save`, `SaveAsync` and `WriteTo` accept `linearized: true`.
Add `compressed: true` for object packing. `Document.IsLinearized` and
the verifier both search for `/Linearized` in the first object within
1,024 bytes. A string can match and the numeric version goes unchecked
(`vt0t`). Inspect the bytes from `Save` or `SaveAsync`, or collect the
output of `WriteTo`. Compare `/N` with the reopened page count because
the verifier uses the declared count to read hint rows (`x9z7`).

```ts
interface LinearizationCheck { linearized: boolean; errors: string[]; }
declare function verifyLinearization(bytes: Uint8Array): LinearizationCheck;
```

## Module boundaries

- `linearize.ts` owns placement, hints, serialization and verification.
- `serializer.ts` checks combinations and routes a full rewrite.
- `document.ts` handles revision policy and the PDF/A-1 guard.
- `xref.ts` detects the input header and reads both sections.
- `index.ts` exports `verifyLinearization` and `LinearizationCheck`.

## Errors

`UnsupportedFeatureError` covers an empty page tree, encrypted output,
incremental output, stream re-filtering and compressed linearization of
a document declaring PDF/A-1. Set `encrypt: false` to authorize plaintext
output from an encrypted input.

## Testing (TDD)

The [verification record](../notes/2026-12-24-fast-web-view.md) maps
the original tasks to fixtures and qpdf checks. The built-in tests run
without qpdf. When qpdf is available, the compressed layout suite also
checks the file independently. Negative cases include a corrupt offset,
a changed hint and a damaged compressed object reference. Check
[the first shared offset](../notes/2026-12-24-fast-web-view.md#check-the-first-shared-object-offset)
independently (`iw2f`).

## Documentation

See [classic output](../../../README.md#save-and-check-a-fast-web-view-pdf)
and [compressed output](../../../README.md#save-a-compressed-pdf-for-fast-web-view).
