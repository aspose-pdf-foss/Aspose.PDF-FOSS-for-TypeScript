import { describe, it, expect } from 'vitest';
import { decodeCodeBlock } from '../src/jpxt1.js';

// Tier-1 is validated for spec-conformance end-to-end via the lossless fixture in
// test/jpx.test.ts (an exact reconstruction is impossible with a wrong Tier-1).
// These unit tests pin the degenerate contract.

describe('EBCOT Tier-1', () => {
  it('unshifts a coefficient at the Maxshift threshold and keeps the background magnitude', () => {
    // Three planes, seven passes. The second sample is just below 2^2.
    const block = { width: 2, height: 1, numBitPlanes: 3, style: 0, sbType: 'LL' as const,
      segments: [{ data: Uint8Array.of(0x02, 0xf0), passes: 7, raw: false }] };
    expect(Array.from(decodeCodeBlock(block))).toEqual([4, -3]);
    expect(Array.from(decodeCodeBlock({ ...block, roiShift: 2 }))).toEqual([1, -3]);
  });

  it('decodes an empty segment (zero passes) to all-zero coefficients', () => {
    const out = decodeCodeBlock({ width: 4, height: 4, segments: [], style: 0, numBitPlanes: 8, sbType: 'LL' });
    expect(out.length).toBe(16);
    expect(Array.from(out).every((v) => v === 0)).toBe(true);
  });

  it('produces a width*height coefficient array', () => {
    const out = decodeCodeBlock({ width: 3, height: 5, segments: [], style: 0, numBitPlanes: 8, sbType: 'HH' });
    expect(out.length).toBe(15);
  });
});
