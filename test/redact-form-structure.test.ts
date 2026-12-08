import { expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { UnsupportedFeatureError } from '../src/errors.js';
import { inflateStream } from '../src/flate.js';
import { isDict, isStream, name, type PdfObject } from '../src/types.js';
import { visitContent } from '../src/text.js';
import { buildRawPdf } from './helpers/build-page-tree-pdf.js';
import { decodePng } from './helpers/decode-png.js';

function stream(content: string, entries = ''): string {
  return `<< ${entries} /Length ${content.length} >>\nstream\n${content}\nendstream`;
}

function form(key: number, label: string): string {
  const content = `/P << /MCID 0 /ActualText (${label}) >> BDC BT /F 12 Tf 10 20 Td (visible) Tj ET EMC\n`
    + '/P << /MCID 1 >> BDC BT /F 12 Tf 10 70 Td (upper) Tj ET EMC';
  return stream(content, `/Type /XObject /Subtype /Form /BBox [0 0 100 100] /StructParents ${key} `
    + '/Resources << /Font << /F << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >>');
}

function taggedForms(shareTaggedForm = false): Uint8Array {
  const secondForm = shareTaggedForm ? '6 0 R' : '7 0 R';
  return buildRawPdf([
    '<< /Type /Catalog /Pages 2 0 R /StructTreeRoot 8 0 R /MarkInfo << /Marked true >> >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 /MediaBox [0 0 100 100] >>',
    '<< /Type /Page /Parent 2 0 R /Resources << /XObject << /F 6 0 R >> >> /Contents 5 0 R >>',
    `<< /Type /Page /Parent 2 0 R /Resources << /XObject << /F ${secondForm} >> >> /Contents 5 0 R >>`,
    stream('/F Do'),
    form(4, 'private-form'),
    form(5, 'other-page'),
    '<< /Type /StructTreeRoot /K [9 0 R 11 0 R 12 0 R] /ParentTree << /Nums [4 [9 0 R 11 0 R] 5 [12 0 R]] >> >>',
    '<< /Type /StructElem /S /P /P 8 0 R /Pg 3 0 R /Alt (private-owner) /K 10 0 R >>',
    '<< /Type /MCR /Stm 6 0 R /MCID 0 >>',
    '<< /Type /StructElem /S /P /P 8 0 R /Alt (upper-owner) /K [<< /Type /MCR /Pg 3 0 R /Stm 6 0 R /MCID 1 >>] >>',
    `<< /Type /StructElem /S /P /P 8 0 R /Pg 4 0 R /Alt (other-owner) /K << /Type /MCR /Stm ${secondForm} /MCID 0 >> >>`,
  ]);
}

function editedForm(doc: Document, pageIndex: number): PdfObject {
  const objects = doc.resolve(doc.Pages[pageIndex].Resources!.get('XObject'));
  if (!isDict(objects)) throw new Error('missing Form resources');
  return objects.get('F')!;
}

it('rebinds all structure references to the edited Form and drops its private bytes on full save', () => {
  const doc = Document.Open(taggedForms());
  doc.Pages[0].Redact([[0, 10, 95, 37]]);
  const saved = Document.Open(doc.Save());
  const forms = [...saved.objectEntries()].map(([, object]) => object).filter(isStream)
    .map(object => Buffer.from(inflateStream(object)).toString('latin1'));
  expect(forms.join('\n')).not.toContain('private-form');
  expect(forms.join('\n')).toContain('other-page');
  expect(saved.Pages[0].GetText()).toContain('upper');
  const image = decodePng(saved.Pages[0].ToImage({ scale: 1 }));
  expect(image.at(90, 75)).toEqual([0, 0, 0, 255]);
  expect(image.at(97, 75)).toEqual([255, 255, 255, 255]);
  const tree = saved.GetStructTree()!;
  for (const [key, mcid, index, alt] of [[4, 0, 0, undefined], [4, 1, 0, 'upper-owner'], [5, 0, 1, 'other-owner']] as const) {
    const element = tree.ElementFor(key, mcid)!;
    expect(element.Alt).toBe(alt);
    const kids = saved.resolve(element.Dict.get('K'));
    const mcr = Array.isArray(kids) ? saved.resolve(kids[0]) : kids;
    if (!isDict(mcr)) throw new Error('missing marked-content reference');
    expect(mcr.get('Stm')).toEqual(editedForm(saved, index));
  }
});

it('preserves both pages and their structure when a tagged Form has conflicting page bindings', () => {
  const doc = Document.Open(taggedForms(true));
  const before = doc.Save();
  expect(() => doc.Pages[0].Redact([[0, 10, 95, 37]])).toThrow(UnsupportedFeatureError);
  expect(doc.Save()).toEqual(before);
});

it('retains earlier marks when a later marked page has contradictory Form ownership', () => {
  const doc = Document.Open(taggedForms(true));
  doc.Pages[0].AddRedact({ rect: [1, 1, 4, 4] });
  doc.Pages[1].AddRedact({ rect: [0, 10, 95, 37] });
  const before = doc.Save();
  expect(() => doc.ApplyRedactions()).toThrow(UnsupportedFeatureError);
  expect(Buffer.from(doc.Save()).equals(Buffer.from(before))).toBe(true);
});

it.each(['duplicate', 'exhausted'])('preflights the parent tree before consuming marks (%s keys)', reason => {
  const doc = sharedEntry(true);
  const root = doc.GetStructTree()!.Dict;
  const pt = doc.resolve(root.get('ParentTree'));
  if (!isDict(pt)) throw new Error('missing parent tree');
  if (reason === 'exhausted') root.set('ParentTreeNextKey', Number.MAX_SAFE_INTEGER);
  else {
    const kids = doc.resolve(pt.get('Kids'));
    if (!Array.isArray(kids)) throw new Error('missing parent tree leaf');
    kids.push(new Map([['Nums', [7, [], 7, []]]]));
  }
  doc.Pages[0].AddRedact({ rect: [1, 1, 4, 4] });
  doc.Pages[1].AddRedact({ rect: [8, 18, 15, 35] });
  const before = doc.Save();
  expect(() => doc.ApplyRedactions()).toThrow(UnsupportedFeatureError);
  expect(Buffer.from(doc.Save()).equals(Buffer.from(before))).toBe(true);
});

function sharedEntry(acrossPages: boolean) {
  const second = acrossPages ? '/Shared Do' : '';
  return Document.Open(buildRawPdf([
    '<< /Type /Catalog /Pages 2 0 R /StructTreeRoot 8 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 /MediaBox [0 0 220 100] /Resources << /XObject << /F 6 0 R /Shared 6 0 R >> >> >>',
    '<< /Type /Page /Parent 2 0 R /Contents 5 0 R >>',
    '<< /Type /Page /Parent 2 0 R /Contents 7 0 R >>',
    stream(acrossPages ? '/F Do' : '/F Do q 1 0 0 1 110 0 cm /F Do Q'),
    form(4, 'spoken replacement'), stream(second),
    '<< /Type /StructTreeRoot /K 9 0 R /ParentTree << /Kids [<< /Limits [4 4] /Nums [4 [10 0 R 11 0 R null]] >>] >> >>',
    '<< /Type /StructElem /S /Sect /P 8 0 R /Pg 3 0 R /ActualText (group text) /K [10 0 R 11 0 R] >>',
    '<< /Type /StructElem /S /P /P 9 0 R /Alt (visible text) /K << /Type /MCR /Stm 6 0 R /StmOwn 6 0 R /MCID 0 >> >>',
    '<< /Type /StructElem /S /P /P 9 0 R /Alt (upper text) /K << /Type /MCR /Stm 6 0 R /MCID 1 >> >>',
  ]));
}

for (const across of [false, true]) for (const target of [0, 1]) {
  it(`isolates tagged draw ${target + 1} ${across ? 'across pages' : 'on one page'} after a full save`, () => {
    const doc = sharedEntry(across);
    const otherPage = across ? 1 - target : 0;
    const before = decodePng(doc.Pages[otherPage].ToImage({ scale: 1 }));
    const x = across ? 0 : target * 110;
    doc.Pages[across ? target : 0].Redact([[x + 8, 18, x + 15, 35]]);
    const saved = Document.Open(doc.Save());
    const after = decodePng(saved.Pages[otherPage].ToImage({ scale: 1 }));
    const start = across ? 0 : (1 - target) * 110;
    for (let y = 0; y < before.height; y++) {
      const offset = (y * before.width + start) * before.channels;
      const end = offset + (across ? before.width : 100) * before.channels;
      expect(after.data.subarray(offset, end)).toEqual(before.data.subarray(offset, end));
    }
    const tree = saved.GetStructTree()!;
    const keys: number[] = [];
    for (const page of saved.Pages) {
      visitContent(saved, page, { enterForm(_name, form) {
        const key = Number(form.dict.get('StructParents'));
        const edited = keys.length === target;
        const content = Buffer.from(inflateStream(form)).toString('latin1');
        expect(content.includes('spoken replacement')).toBe(!edited);
        const section = tree.Children[keys.length];
        expect(section.ActualText).toBe(edited ? undefined : 'group text');
        for (const mcid of [0, 1]) {
          const owner = tree.ElementFor(key, mcid)!;
          expect(owner.Parent!.Dict).toBe(section.Dict);
          expect(owner.Alt).toBe(mcid ? 'upper text' : edited ? undefined : 'visible text');
          expect(owner.GetText()).toBe(mcid ? 'upper' : edited ? 'isible' : 'visible');
          const mcr = saved.resolve(owner.Dict.get('K'));
          if (!isDict(mcr)) throw new Error('missing MCR');
          expect(saved.resolve(mcr.get('Stm'))).toBe(form);
          if (!mcid) expect(saved.resolve(mcr.get('StmOwn'))).toBe(form);
          expect(saved.resolve(mcr.get('Pg') ?? owner.Dict.get('Pg') ?? section.Dict.get('Pg'))).toBe(page.Dict);
        }
        keys.push(key);
        return () => {};
      } });
    }
    expect(keys).toHaveLength(2);
    expect(keys[1 - target]).toBe(4);
    expect(keys[target]).toBeGreaterThan(4);
  });
}

it('keeps the two namespaces distinct on a subsequent edit of the other placement', () => {
  const first = sharedEntry(false);
  first.Pages[0].Redact([[8, 18, 15, 35]]);
  const doc = Document.Open(first.Save());
  doc.Pages[0].Redact([[118, 18, 125, 35]]);
  const saved = Document.Open(doc.Save());
  const tree = saved.GetStructTree()!;
  expect(tree.Children).toHaveLength(2);
  const owners = tree.Children.map(section => section.Children[0]);
  expect(owners.map(owner => [owner.Alt, owner.GetText()])).toEqual([[undefined, 'isible'], [undefined, 'isible']]);
  visitContent(saved, saved.Pages[0], { enterForm(_name, form) {
    const owner = tree.ElementFor(Number(form.dict.get('StructParents')), 0)!;
    expect(owners.some(node => node.Dict === owner.Dict)).toBe(true);
    const mcr = saved.resolve(owner.Dict.get('K'));
    if (!isDict(mcr)) throw new Error('missing MCR');
    expect(saved.resolve(mcr.get('Stm'))).toBe(form);
    return () => {};
  } });
});

it.each(['on one page', 'across pages', 'inside a caller'])('preserves both neighbours of a middle draw %s', kind => {
  const across = kind === 'across pages';
  const doc = sharedEntry(across);
  if (across) {
    const { page: third } = doc.AddPage();
    third.Dict.set('Resources', doc.Pages[0].Resources!);
    third.Dict.set('Contents', doc.Pages[0].Dict.get('Contents')!);
  } else {
    const page = doc.Pages[0];
    const raw = Buffer.from('/F Do q 1 0 0 1 70 0 cm /F Do Q q 1 0 0 1 140 0 cm /F Do Q');
    if (kind === 'inside a caller') {
      const wrapper = doc.allocObject({ kind: 'stream', raw, dict: new Map<string, PdfObject>([
        ['Subtype', name('Form')], ['BBox', [0, 0, 220, 100]], ['Resources', page.Resources!],
      ]) });
      page.Dict.set('Resources', new Map([['XObject', new Map([['Wrapper', wrapper]])]]));
      page.Dict.set('Contents', doc.allocObject({ kind: 'stream', dict: new Map(), raw: Buffer.from('/Wrapper Do') }));
    } else page.Dict.set('Contents', doc.allocObject({ kind: 'stream', dict: new Map(), raw }));
  }
  const x = across ? 0 : 70;
  doc.Pages[across ? 1 : 0].Redact([[x + 8, 18, x + 15, 35]]);
  const saved = Document.Open(doc.Save());
  const tree = saved.GetStructTree()!;
  expect(tree.Children.map(section => section.Children[0].GetText())).toEqual(['visible', 'isible', 'visible']);
  const keys: number[] = [];
  for (const page of saved.Pages) {
    visitContent(saved, page, { enterForm(_name, form) {
      if (!form.dict.has('StructParents')) return () => {};
      const key = Number(form.dict.get('StructParents'));
      const section = tree.Children[keys.length];
      expect(tree.ElementFor(key, 0)!.Parent!.Dict).toBe(section.Dict);
      expect(section.ActualText).toBe(keys.length === 1 ? undefined : 'group text');
      keys.push(key);
      return () => {};
    } });
  }
  expect(new Set(keys).size).toBe(3);
});
