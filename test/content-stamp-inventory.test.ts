import { describe, expect, it } from 'vitest';
import { Document, LoadLimits, ResourceLimitError } from '../src/index.js';
import { streamOf } from '../src/pagecontent.js';
import { enc } from '../src/serialize.js';
import { name, type PdfArray, type PdfDict, type PdfStream } from '../src/types.js';
import { buildBlankPage } from './helpers/build-annot-target.js';

// The C++ writer can put several independent placements in the same stream.
// Its editor preserves X/Y and changes Dx/Dy, Hidden and the clipping path.
function block(id: number, hidden = false): string {
  return `/AspStamp <</StampId ${id} /X 18.5 /Y 70 /Dx -3 /Dy 4 /Hidden ${hidden}>> BDC q 1 0 0 1 -3 4 cm` +
    (hidden ? ' 0 0 0 0 re W n' : '') + '\nBT /AspHelv 12 Tf 18.5 70 Td (Review) Tj ET\nQ EMC\n';
}

function fixture(...streams: string[]): Document {
  const doc = Document.Open(buildBlankPage());
  doc.Pages[0].Dict.set('Contents', streams.map(text => doc.allocObject(streamOf(enc(text)))));
  return doc;
}

describe('content stamp inventory across PDF writers', () => {
  it.each([{ compressed: true }, { incremental: true }])('lists a mixed page in paint order after %j', options => {
    const doc = fixture(block(7, true) + block(0));
    const page = doc.Pages[0];
    const tag = doc.CreateStructTree().Append('P');
    page.AddText('Tagged', 10, 70, { stampId: '7', tag });
    page.AddText('Behind', 10, 90, { stampId: 7, behind: true });
    const reopened = Document.Open(doc.Save(options)), out = reopened.Pages[0];
    const before = reopened.Save(), contents = out.Contents;
    expect(out.GetContentStamps()).toEqual([7, 7, 0, '7'].map(id => ({ id, kind: 'text' })));
    const report = out.InspectContentStamps();
    expect(report.issues).toEqual([]);
    expect(report.stamps.map(s => [s.format, s.id, s.duplicate, s.ambiguous])).toEqual([
      ['stream', 7, true, false], ['AspStamp', 7, true, false],
      ['AspStamp', 0, false, false], ['stream', '7', false, false],
    ]);
    expect(report.stamps[1]).toMatchObject({ x: 18.5, y: 70, dx: -3, dy: 4, hidden: true, opIndex: 0 });
    expect(report.stamps[2]).toMatchObject({ hidden: false, streamIndex: report.stamps[1].streamIndex });
    expect(out.InspectContentStamps()).toEqual(report);
    expect(out.Contents).toEqual(contents);
    expect(reopened.GetStructTree()!.Children[0].GetText()).toBe('Tagged');
    expect(reopened.Save()).toEqual(before);
  });

  it('ignores strings, comments, inline image data and unrelated BDC tags', () => {
    const fake = '/AspStamp <</StampId 93>> BDC q Q EMC';
    const pixels = ' EI ' + fake;
    const doc = fixture(
      `% ${fake}\nBT (${fake}) Tj [<${Buffer.from(fake).toString('hex')}>] TJ ET\n` +
      `BI /W ${pixels.length} /H 1 /BPC 8 /CS /G /L ${pixels.length} ID ${pixels} EI\n` +
      '/Artifact << /StampId 1 >> BDC /Span << /MCID 3 >> BDC q Q EMC EMC\n' +
      '/AspStampExtra <</StampId 2>> BDC EMC\n' + block(11),
    );
    const page = Document.Open(doc.Save()).Pages[0], before = page.Contents;
    expect(page.GetContentStamps()).toEqual([{ id: 11, kind: 'text' }]);
    expect(page.InspectContentStamps().issues).toEqual([]);
    expect(page.Contents).toEqual(before);
  });

  it('ignores a false EI followed by stamp tokens inside unfiltered inline samples without /Length', () => {
    const data = 'abc EI /AspStamp <</StampId 88>> BDC q Q EMC xxx';
    const doc = fixture(`BI /W ${data.length} /H 1 /BPC 8 /CS /G ID ${data} EI\n` + block(5));
    const page = Document.Open(doc.Save()).Pages[0];
    expect(page.GetContentStamps()).toEqual([{ id: 5, kind: 'text' }]);
  });

  it('tracks marked-content depth and split operands across streams without scanning a split literal', () => {
    const doc = fixture('BT (start', '/AspStamp <</StampId 4>> BDC EMC', 'end) Tj ET /P << /MCID 2 >> BDC /Asp#53tamp',
      '<< /StampId 8 /Hidden true >> BDC q /Artifact BMC', 'EMC Q EMC EMC');
    const page = Document.Open(doc.Save()).Pages[0];
    expect(page.InspectContentStamps()).toMatchObject({
      stamps: [{ id: 8, streamIndex: 3, opIndex: 0, endStreamIndex: 4, endOpIndex: 2, ambiguous: false, hidden: true }],
      issues: [],
    });
  });

  it('distinguishes overlapping identities from repeated IDs in separate placements', () => {
    const doc = fixture('/AspStamp <</StampId 9>> BDC ' + block(10) + 'EMC\n' + block(10), block(12));
    const refs = doc.Pages[0].Dict.get('Contents') as PdfArray;
    const stream = doc.resolve(refs[1]) as PdfStream;
    stream.dict.set('AsposeStampID', 22);
    stream.dict.set('AsposeStampKind', name('image'));
    const report = Document.Open(doc.Save()).Pages[0].InspectContentStamps();
    expect(report.stamps.map(s => [s.id, s.ambiguous, s.duplicate])).toEqual([
      [9, true, false], [10, true, true], [10, false, true], [22, true, false], [12, true, false],
    ]);
  });

  it('reports malformed and unclosed markers without guessing an ID or swallowing a later placement', () => {
    const doc = fixture(
      '/AspStamp <</StampId 8 /StampId 12>> BDC EMC /AspStamp <</Hidden true>> BDC EMC\n' +
      '/AspStamp <</StampId 1.5>> BDC EMC /AspStamp <</StampId 4 /Hidden (false)>> BDC EMC\n' +
      block(-7) + '/AspStamp <</StampId 10>> BDC q Q',
    );
    const result = doc.Pages[0].InspectContentStamps();
    expect(result.stamps.map(s => s.id)).toEqual([-7]);
    expect(result.issues.map(i => i.reason)).toEqual([
      'duplicateKey', 'invalidBlock', 'invalidBlock', 'invalidBlock', 'unclosedBlock',
    ]);
  });

  it('reads named property dictionaries without treating other property lists as stamps', () => {
    const doc = fixture('/Span /S BDC EMC /AspStamp /S BDC q Q EMC');
    const properties: PdfDict = new Map([['S', doc.allocObject(new Map([['StampId', 54]]))]]);
    doc.Pages[0].Dict.set('Resources', new Map([['Properties', properties]]));
    expect(Document.Open(doc.Save()).Pages[0].GetContentStamps()).toEqual([{ id: 54, kind: 'text' }]);
  });

  it('retains dictionary IDs when another stream cannot be read and reports invalid stream metadata', () => {
    const doc = fixture('q Q', 'damaged', block(3));
    const [first, bad] = (doc.Pages[0].Dict.get('Contents') as PdfArray).map(r => doc.resolve(r) as PdfStream);
    first.dict.set('AsposeStampID', 20);
    bad.dict.set('AsposeStampKind', name('page'));
    bad.dict.set('AsposeStampID', 2);
    bad.dict.set('Filter', name('Unknown'));
    const report = doc.Pages[0].InspectContentStamps();
    expect(report.stamps.map(s => s.id)).toEqual([2, 3]);
    expect(report.issues).toEqual([{ streamIndex: 0, reason: 'invalidStream' }, { streamIndex: 1, reason: 'unreadableStream' }]);
  });

  it('charges cumulative page byte and token limits across separate streams', () => {
    const bytes = fixture('q Q', 'q Q').Save();
    for (const limit of [{ maxContentTokens: 3 }, { maxContentBytes: 5 }]) {
      const doc = Document.Open(bytes, { limits: LoadLimits.defaults.with(limit) });
      expect(() => doc.Pages[0].GetContentStamps()).toThrow(ResourceLimitError);
    }
  });
});
