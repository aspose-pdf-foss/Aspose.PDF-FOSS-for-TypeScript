import { describe, expect, it } from 'vitest';
import { decodeTiff, openTiffFrames, tiffGeometry } from '../src/tiff.js';
import { LoadLimits } from '../src/loadlimits.js';
import { baseTags, buildTiff, type TiffTag } from './helpers/build-tiff.js';

function frame(tags: TiffTag[]) {
  return { tags: baseTags(1, 1, 1, tags), blocks: [Uint8Array.of(0x80)] };
}

describe('TIFF and EXIF physical metadata', () => {
  it.each([true, false])('reads each frame in its declared byte order (little endian: %s)', le => {
    const data = buildTiff({ le, pages: [
      frame([
        { tag: 282, type: 5, values: [601, 2] },
        { tag: 283, type: 5, values: [50, 1] },
        { tag: 274, type: 3, values: [6] },
      ]),
      frame([
        { tag: 282, type: 5, values: [500, 5] },
        { tag: 283, type: 5, values: [100, 2] },
        { tag: 296, type: 3, values: [3] },
      ]),
    ] });
    const frames = openTiffFrames(data);
    expect(frames.count).toBe(2);
    // The index is already built. Breaking the link to frame 1 detects any
    // subsequent walk of the chain on either the density or the pixel path.
    const view = new DataView(data.buffer);
    const first = view.getUint32(4, le);
    view.setUint32(first + 2 + view.getUint16(first, le) * 12, 0, le);
    expect(frames.geometry(0)).toEqual({ dpiX: 300.5, dpiY: 50, orientation: 6 });
    expect(frames.geometry(1)).toEqual({ dpiX: 254, dpiY: 127 });
    expect(frames.decode(1, LoadLimits.defaults)).toMatchObject({ kind: 'gray', samples: Uint8Array.of(0x80) });
  });

  it('uses EXIF IFD0 even with a broken thumbnail link and an unrelated invalid tag', () => {
    const data = buildTiff({ pages: [frame([
      { tag: 274, type: 3, values: [8] },
      { tag: 40000, type: 5, values: [1, 1] },
    ])] });
    const view = new DataView(data.buffer);
    const ifd = view.getUint32(4, true);
    const next = ifd + 2 + view.getUint16(ifd, true) * 12;
    view.setUint32(next, 0xffffffff, true);
    view.setUint32(next - 4, 0xffffffff, true); // value offset of last (unrelated) tag
    expect(tiffGeometry(data)).toEqual({ orientation: 8 });
  });

  it.each([0, 1])('invalid rational component %i leaves the other axis intact', index => {
    const bad = [100, 1];
    bad[index] = 0;
    const data = buildTiff({ pages: [frame([
      { tag: 282, type: 5, values: bad },
      { tag: 283, type: 5, values: [900, 3] },
      { tag: 296, type: 3, values: [2] },
      { tag: 274, type: 3, values: [9] },
    ])] });
    expect(tiffGeometry(data)).toEqual({ dpiY: 300 });
  });

  it('ignores unitless resolution independently of orientation', () => {
    const data = buildTiff({ pages: [frame([
      { tag: 282, type: 5, values: [100, 1] },
      { tag: 296, type: 3, values: [1] },
      { tag: 274, type: 3, values: [3] },
    ])] });
    expect(tiffGeometry(data)).toEqual({ orientation: 3 });
  });

  it('ignores resolution and orientation fields with the wrong type or count', () => {
    const data = buildTiff({ pages: [frame([
      { tag: 282, type: 4, values: [100] },
      { tag: 283, type: 5, values: [600, 1, 300, 1] },
      { tag: 274, type: 4, values: [2] },
    ])] });
    expect(tiffGeometry(data)).toEqual({});
  });

  it.each([4, 8])('decodes the pixels when optional resolution has a damaged count or offset (%i)', field => {
    const data = buildTiff({ pages: [frame([
      { tag: 282, type: 5, values: [300, 1] },
      { tag: 274, type: 3, values: [5] },
    ])] });
    const view = new DataView(data.buffer);
    const ifd = view.getUint32(4, true);
    const lastEntry = ifd + 2 + (view.getUint16(ifd, true) - 1) * 12; // tag 282
    view.setUint32(lastEntry + field, 0xffffffff, true);
    expect(decodeTiff(data)).toMatchObject({ kind: 'gray', samples: Uint8Array.of(0x80) });
    expect(openTiffFrames(data).geometry(0)).toEqual({ orientation: 5 });
  });

  it('ignores a damaged EXIF header or directory', () => {
    for (const data of [
      Uint8Array.of(1, 2), Uint8Array.of(0x49, 0x49, 43, 0, 8, 0, 0, 0),
      Uint8Array.of(0x49, 0x49, 42, 0, 8, 0, 0, 0, 0xff, 0xff),
    ]) expect(tiffGeometry(data)).toEqual({});
  });
});
