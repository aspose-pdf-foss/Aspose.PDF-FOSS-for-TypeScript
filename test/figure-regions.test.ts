import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { LoadLimits } from '../src/loadlimits.js';
import { detectFigureRegions } from '../src/figureregions.js';
import { isDict, isStream, name, type PdfObject } from '../src/types.js';
import { buildTextStatePdf } from './helpers/build-text-state-pdf.js';

// Four filled bars and a baseline, as in the pinned Java fixture.
const chart = '10 20 8 20 re f 22 20 8 35 re f 34 20 8 45 re f 46 20 8 25 re f 2 w 8 18 m 60 18 l S';
function boxes(doc: Document) {
  return detectFigureRegions(doc, doc.Pages).map(region => region.bbox);
}

describe('path-drawn figure regions', () => {
  it('keeps two plots separate, including a rotated form on a rotated page', () => {
    const doc = Document.Open(buildTextStatePdf(chart + ' q 0 1 -1 0 250 100 cm /Fm0 Do Q', chart));
    doc.Pages[0].Rotate = 90;
    expect(boxes(doc)).toEqual([[7, 17, 61, 65], [185, 107, 233, 161]]);
  });

  it('preserves the control-point extent of a stroked curve', () => {
    const doc = Document.Open(buildTextStatePdf('2 w 20 20 m 20 90 90 90 90 20 c S'));
    expect(boxes(doc)).toEqual([[19, 19, 91, 91]]);
  });

  it('prefers the authored figure box and leaves other ink on its tagged page alone', () => {
    const doc = Document.Open(buildTextStatePdf(chart));
    const fig = doc.CreateStructTree().Append('Figure');
    fig.Dict.set('Pg', doc.pageRef(1));
    fig.SetLayoutAttributes({ bbox: [3, 5, 65, 75] });
    expect(boxes(doc)).toEqual([[3, 5, 65, 75]]);
  });

  it('rejects a page frame, decorative rules, clip paths and an artifact form around body text', () => {
    const doc = Document.Open(buildTextStatePdf(
      '40 40 520 740 re S 40 400 m 560 400 l S 40 405 m 560 405 l S ' +
      'BT /F1 14 Tf 50 420 Td (Body text) Tj ET /Artifact BMC /Fm0 Do EMC 40 40 40 40 re W n', chart));
    expect(boxes(doc)).toEqual([]);
  });

  it('discards an earlier plot when later content exhausts the page budget', () => {
    const doc = Document.Open(buildTextStatePdf(chart + ' ' + '10 10 5 5 re f '.repeat(300)));
    expect(boxes(doc)).toEqual([]);
  });

  it('keeps plots separate over a painted page background', () => {
    const doc = Document.Open(buildTextStatePdf('1 g 0 0 612 792 re f ' + chart + ' q 1 0 0 1 200 0 cm /Fm0 Do Q', chart));
    expect(boxes(doc)).toEqual([[7, 17, 61, 65], [207, 17, 261, 65]]);
  });

  it('leaves prose inside a border closed by an explicit line alone', () => {
    const doc = Document.Open(buildTextStatePdf('40 40 m 560 40 l 560 740 l 40 740 l 40 40 l S BT /F1 14 Tf 50 420 Td (Body text) Tj ET'));
    expect(boxes(doc)).toEqual([]);
  });

  it('uses the declared bounds on the page named by the figure MCR', () => {
    // A declared box locates the figure without interpreting its page content.
    const doc = Document.Open(buildTextStatePdf('/Figure <</MCID 0>> BDC ' + chart + ' EMC'),
      { limits: LoadLimits.defaults.with({ maxContentTokens: 1 }) });
    const figure = doc.CreateStructTree().Append('Figure');
    figure.Dict.set('K', new Map<string, PdfObject>([
      ['Type', name('MCR')], ['Pg', doc.pageRef(1)], ['MCID', 0],
    ]));
    figure.SetLayoutAttributes({ bbox: [3, 5, 65, 75] });
    expect(boxes(doc)).toEqual([[3, 5, 65, 75]]);
  });

  it('measures a tagged curve when the author supplied no layout bounds', () => {
    const doc = Document.Open(buildTextStatePdf('/Figure <</MCID 0>> BDC 2 w 20 20 m 20 90 90 90 90 20 c S EMC'));
    const figure = doc.CreateStructTree().Append('Figure');
    figure.Dict.set('Pg', doc.pageRef(1));
    figure.Dict.set('K', 0);
    expect(boxes(doc)).toEqual([[19, 19, 91, 91]]);
  });

  it('charges repeated form content to one page budget', () => {
    const doc = Document.Open(buildTextStatePdf(chart + ' /Fm0 Do /Fm0 Do', ' '.repeat(140_000)));
    expect(boxes(doc)).toEqual([]);
  });

  it('respects content clips, the form box and restored graphics state', () => {
    const doc = Document.Open(buildTextStatePdf(
      'q 1 0 0 1 100 0 cm 200 200 20 20 re W n ' + chart + ' Q q 1 0 0 1 200 0 cm /Fm0 Do Q ' +
      'q 0 0 100 100 re W n ' + chart + ' Q', chart));
    const form = doc.resolve(doc.Pages[0].Resources!.get('XObject'));
    if (!isDict(form)) throw new Error('fixture requires XObjects');
    const stream = doc.resolve(form.get('Fm0'));
    if (!isStream(stream)) throw new Error('fixture requires a form');
    stream.dict.set('BBox', [300, 300, 400, 400]);
    expect(boxes(doc)).toEqual([[7, 17, 61, 65]]);
  });
});
