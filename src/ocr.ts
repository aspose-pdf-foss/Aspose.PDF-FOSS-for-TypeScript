/** The OCR seam (`3ywf.3`): pixels in, positioned text out.
 *
 *  `RecognizeText` and `MakeSearchable` pass rendered PNG pages to an
 *  {@link OcrEngine} supplied by the caller. Use `aiOcrEngine` with a
 *  vision model for line boxes or supply a recognizer with word boxes
 *  for finer placement. This types-only module imports nothing. */

/** A rendered page. */
export interface OcrImage {
  bytes: Uint8Array;
  mediaType: 'image/png' | 'image/jpeg';
  /** Pixels. */
  width: number;
  height: number;
}

/** One recognized run of text — a word or a whole line — and where it sits:
 *  `box` is `[x0, y0, x1, y1]` in image PIXELS, origin top-left, y downward. */
export interface OcrSpan {
  text: string;
  box: [x0: number, y0: number, x1: number, y1: number];
}

/** Recognizes the text in a page image. */
export interface OcrEngine {
  recognize(image: OcrImage, opts: { signal?: AbortSignal }): Promise<OcrSpan[]>;
}
