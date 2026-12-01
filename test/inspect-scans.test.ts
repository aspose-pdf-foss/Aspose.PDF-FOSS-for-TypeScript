import { describe, expect, it, vi } from 'vitest';
import { Document } from '../src/document.js';
import { LoadLimits } from '../src/loadlimits.js';
import { ResourceLimitError, UnsupportedFeatureError } from '../src/errors.js';
import * as crypto from '../src/crypto.js';
import { buildMultiPageTextPdf } from './helpers/build-text-pdf.js';
import { contentPdf } from './helpers/build-hostile-pdf.js';

const doc = (...streams: string[]) => Document.Open(buildMultiPageTextPdf(streams));
const mark = '40 50 20 10 re f';

describe('Document.InspectScans', () => {
  it('ignores near-white noise for ink detection and includes the first channel below the cutoff', () => {
    const d = doc('', '0.96862745 1 1 rg ' + mark, '1 1 0.96470588 rg ' + mark);
    const before = d.Save();
    const result = d.InspectScans();
    expect(result.blankPages).toEqual([1, 2]);
    expect(result.pages.map(p => p.inkBounds)).toEqual([null, null, [40, 50, 60, 60]]);
    expect(result.duplicateGroups).toEqual([]);
    expect(d.InspectScans({ inkTolerance: 0 }).blankPages).toEqual([1]);
    expect(d.Save()).toEqual(before);
  });

  it('puts pixel bounds back in page space for a rotated, offset crop at 144 dpi', () => {
    const d = doc(mark + ' 0 0 20 20 re f');
    d.Pages[0].Dict.set('CropBox', [30, 40, 100, 90]);
    d.Pages[0].Rotate = 90;
    const p = d.InspectScans({ dpi: 144 }).pages[0];
    expect(p).toMatchObject({ page: 1, width: 100, height: 140, inkBounds: [40, 50, 60, 60] });
  });

  it('includes visible annotation appearances by default', () => {
    const d = doc('', '');
    d.Pages[1].AddHighlight({ quads: [50, 70, 70, 70, 50, 50, 70, 50] });
    expect(d.InspectScans().blankPages).toEqual([1]);
    expect(d.InspectScans({ annotations: false })).toMatchObject({ blankPages: [1, 2], duplicateGroups: [[1, 2]] });
  });

  it('clips the last ink pixel to a fractional CropBox edge', () => {
    const d = doc('0 0 300 300 re f');
    d.Pages[0].Dict.set('CropBox', [10, 20, 40.75, 50.75]);
    expect(d.InspectScans().pages[0].inkBounds).toEqual([10, 20, 40.75, 50.75]);
  });

  it('groups matching renders even when their hidden text differs', () => {
    const page = (ocr: string) => mark + ' BT /F1 12 Tf 3 Tr 45 55 Td (' + ocr + ') Tj ET';
    const d = doc(page('one'), '', page('two'), '', page('three'));
    expect(d.Pages[0].GetText()).not.toEqual(d.Pages[2].GetText());
    expect(d.InspectScans().duplicateGroups).toEqual([[1, 3, 5], [2, 4]]);
  });

  it('confirms pixels and dimensions even when candidate hashes collide', () => {
    const d = doc(mark, '', '', mark, '');
    // Same pixel count as page 2, different dimensions.
    d.Pages[4].Dict.set('CropBox', [0, 0, 150, 600]);
    const digest = vi.spyOn(crypto, 'sha256').mockReturnValue(Uint8Array.of(0));
    try {
      expect(d.InspectScans().duplicateGroups).toEqual([[1, 4], [2, 3]]);
      expect(digest).toHaveBeenCalled();
    } finally {
      digest.mockRestore();
    }
  });

  it('handles an empty document and validates options before rendering', () => {
    const d = doc();
    expect(d.InspectScans()).toEqual({ pages: [], blankPages: [], duplicateGroups: [] });
    for (const dpi of [0, -1, Infinity, NaN]) expect(() => d.InspectScans({ dpi })).toThrow(RangeError);
    for (const inkTolerance of [-1, 256, 1.5, NaN]) expect(() => d.InspectScans({ inkTolerance })).toThrow(RangeError);
  });

  it('propagates the document canvas limit', () => {
    const d = Document.Open(buildMultiPageTextPdf(['']), { limits: LoadLimits.defaults.with({ maxCanvasPixels: 90_000 }) });
    expect(d.InspectScans().blankPages).toEqual([1]);
    expect(() => d.InspectScans({ dpi: 144 })).toThrow(ResourceLimitError);
  });

  it('measures image-only ink and refuses to classify an undecodable scan', () => {
    const scanned = (filter: string, bits = 8) => Document.Open(contentPdf(['q 4 0 0 5 1 2 cm /Scan Do Q'], {
      resources: '<< /XObject << /Scan 5 0 R >> >>',
      extraObjects: ['<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray '
        + '/BitsPerComponent ' + bits + ' ' + filter + ' /Length 1 >>\nstream\n!\nendstream'],
    }));
    expect(scanned('').InspectScans().pages[0].inkBounds).toEqual([1, 2, 5, 7]);
    expect(() => scanned('/Filter /DCTDecode').InspectScans()).toThrow(UnsupportedFeatureError);
    // The top bit of "!" (0x21) is zero, so the one packed sample paints black.
    expect(scanned('', 1).InspectScans()).toMatchObject({
      blankPages: [], pages: [{ inkBounds: [1, 2, 5, 7] }],
    });
    expect(() => scanned('', 2).InspectScans()).toThrow(UnsupportedFeatureError);
  });
});
