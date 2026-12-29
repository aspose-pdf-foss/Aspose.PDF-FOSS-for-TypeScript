# Save-time Filter Encoders: ASCII85 / ASCIIHex / LZW / RunLength

**Issue:** aspose-pdf-foss-for-ts-ox6
**Date:** 2026-07-03

## Context

Before `ox6` the reader supported five byte filters and the writer
produced raw or Flate data. The [single-stream helpers](../../../README.md#encode-one-stream)
now encode all five plus [Brotli](2026-11-12-brotli-stream-filter-design.md).

`serializeStream` (`src/serialize.ts`) writes each stream's `raw` verbatim and
recomputes `/Length`, honoring whatever `/Filter` the stream dict already
declares. So a stream's `raw` is expected to already be the encoded payload for
its declared filter — encoding happens when a stream is *built*, not at
serialize time.

## Scope

Add the four missing byte-filter encoders as the exact inverses of the existing
decoders, plus an `encodeStream` helper that builds a `PdfStream` carrying the
chosen `/Filter`. Round-trip tested against the existing decoders. Export the
encoders + helper publicly. README codec note updated.

The [full-save filter pass](2026-07-06-save-streamfilter-reencode-design.md)
shipped separately in `3jf`. It uses these encoders on eligible streams.

## Encoders

Each encoder lives beside its decoder and is its exact inverse
(`decode(encode(x)) === x` for all `x`).

### `ascii85Encode(input: Uint8Array): Uint8Array` (`src/ascii.ts`)
Base-85, 4 bytes → 5 chars in `0x21..0x75` (`!`..`u`). An all-zero 4-byte group
emits `z`. A partial final group of `k` bytes (1..3) emits `k+1` chars (pad the
group with zero bytes, drop the trailing chars). Terminate with `~>`. No `<~`
prefix and no line wrapping — the decoder skips whitespace, so this stays
round-trip-exact and keeps the encoder simple.

### `asciiHexEncode(input: Uint8Array): Uint8Array` (`src/ascii.ts`)
Each byte → two uppercase hex digits; terminate with `>`.

### `runLengthEncode(input: Uint8Array): Uint8Array` (`src/ascii.ts`)
PackBits, the inverse of `runLengthDecode`:
- A run of `n` identical bytes (2 ≤ n ≤ 128) → length byte `257 − n` then the
  byte.
- A literal span of `n` non-repeating bytes (1 ≤ n ≤ 128) → length byte `n − 1`
  then the `n` bytes.
- Terminate with the EOD byte `128`.

The encoder starts a run at two identical bytes. Otherwise it collects
literals until it reaches 128 bytes or the next run. An isolated pair
uses two bytes as a run and three as a literal packet.

### `lzwEncode(input: Uint8Array, earlyChange = 1): Uint8Array` (`src/lzw.ts`)
Variable-width (9..12-bit) LZW, inverse of `lzwDecode`:
- Emit `CLEAR` (256) first; initialize the string table with the 256 singletons
  (next code 258, width 9).
- Standard LZW: grow the current match while `table` contains it; on a miss emit
  the current match's code, add `match + nextByte` at `next++`, and restart the
  match at `nextByte`.
- The decoder skips insertion for the first literal after CLEAR. During
  the run, widen when `next - 1 === (1 << width) - earlyChange`, up to 12 bits.
- When the table is full (`next` would exceed 4095 given the width cap), emit
  `CLEAR` and reset table/width/next.
- Emit the final pending match. For EOD (257) check `next` itself
  against the threshold, since the decoder has caught up. Pack codes
  MSB-first. [Check both EarlyChange settings](../notes/2026-12-17-codecs-standards-and-loaders.md#check-one-encoded-stream)
  by reading through EOD.

`earlyChange = 1` is the PDF default. The direct LZW helpers also
support 0 when both sides use it.

## Dispatch + stream helper (`src/filters.ts`)

- `encodeFilter(filter: string, input: Uint8Array): Uint8Array` accepts
  `FlateDecode`, `LZWDecode`, `ASCII85Decode`, `ASCIIHexDecode`,
  `RunLengthDecode` and `BrotliDecode`. The first five also accept
  `Fl`, `LZW`, `A85`, `AHx` and `RL` respectively. It applies no predictor.
- `encodeStream(bytes: Uint8Array, filter: string, extraDict?: PdfDict): PdfStream`
  copies the supplied map, preserves the filter spelling and sets
  `/Length` to the length of `encodeFilter(filter, bytes)`. The result
  round-trips plain bytes with default parameters. [Copied predictor
  settings](../notes/2026-12-17-codecs-standards-and-loaders.md#check-copied-decode-parameters)
  can change the decoded result (`pnwo`).

## Public surface (`src/index.ts`)

Export `ascii85Encode`, `asciiHexEncode`, `runLengthEncode`, `lzwEncode`, and
`encodeFilter` and `encodeStream`. The full-save pass uses the same
encoder dispatch. `decodeStream` is internal to the package.

## Errors

`encodeFilter` throws `UnsupportedFeatureError` for unknown/unsupported filter
names, matching `decodeOne`. The individual encoders do not throw on any byte
input (they encode arbitrary bytes, including empty input).

## Testing (`test/filter-encode.test.ts`)

- **Round-trip**: for each of the four filters, `decode(encode(x)) === x` over
  edge-case buffers — empty, 1..8 bytes, all-zeros (64 B), a 0..255 ramp, a long
  repetitive run (e.g. 5000× one byte), a mixed run/literal pattern, and a
  pseudo-random binary buffer.
- **Format assertions**: ASCII85 emits `z` for an all-zero group and ends with
  `~>`; ASCIIHex ends with `>`; RunLength compresses a long identical run to a
  handful of bytes and ends with `128`; LZW output begins with the packed
  `CLEAR` code and round-trips across the 9→10→11→12-bit width boundaries.
- **`encodeStream`**: `decodeStream(encodeStream(bytes, 'ASCII85Decode'))`
  returns `bytes` and the produced stream's dict has `/Filter /ASCII85Decode`;
  same for `LZWDecode` and `RunLengthDecode`.

## README

See [the full-save examples](../../../README.md#choose-a-stream-filter) for wrapping and replacement behaviour.
