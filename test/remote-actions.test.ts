import { describe, expect, it } from 'vitest';
import { Document, type ButtonField, type GoToRemoteAction, type LaunchAction, type LinkAnnotation } from '../src/index.js';
import { name, type PdfDict, type PdfObject } from '../src/types.js';
import { buildClassicPdf } from './helpers/build-pdf.js';

const pdf = () => Document.Open(buildClassicPdf(1));
const rect: [number, number, number, number] = [10, 10, 120, 40];
const link = (doc: Document, index = 0) => doc.Pages[0].Annotations[index] as LinkAnnotation;
const raw = (doc: Document, index = 0) => doc.resolve(link(doc, index).Dict.get('A')) as PdfDict;
const file = { Type: 'Filespec' as const, F: 'report.pdf', UF: '資料/報告 №2.pdf', Desc: 'Résumé' };

describe('remote PDF actions', () => {
  it('uses zero-based indices for remote pages beyond the local page count and keeps all view operands', () => {
    const doc = pdf();
    const action: GoToRemoteAction = { type: 'gotoRemote', file, newWindow: false,
      dest: { page: 42, view: { type: 'XYZ', left: 18, top: null, zoom: 1.5 } } };
    doc.Pages[0].AddLink({ rect, action });
    doc.Pages[0].AddLink({ rect, action: { type: 'gotoRemote', file: '別.pdf', dest: { page: 1 } } });
    const saved = Document.Open(doc.Save());
    expect(link(saved).Action).toEqual(action);
    expect(link(saved).Dest).toBeUndefined();
    expect(raw(saved).get('S')).toEqual(name('GoToR'));
    expect(raw(saved).get('D')).toEqual([41, name('XYZ'), 18, null, 1.5]);
    expect(raw(saved).get('NewWindow')).toBe(false);
    const spec = saved.resolve(raw(saved).get('F')) as PdfDict;
    const utf16 = new Uint8Array(Buffer.from('\uFEFF' + file.UF, 'utf16le').swap16());
    expect(spec.get('UF')).toEqual({ kind: 'string', bytes: utf16 });
    expect(raw(saved, 1).get('D')).toEqual([0, name('Fit')]);
    expect(raw(saved, 1).has('NewWindow')).toBe(false);
    expect(link(saved, 1).Action).toMatchObject({ file: '別.pdf', dest: { page: 1 } });
  });

  it('keeps PDF names, Unicode string keys and noncanonical binary keys distinct from local destinations', () => {
    const doc = pdf();
    doc.SetNamedDestination('Chapter', { page: 1 });
    const actions: GoToRemoteAction[] = [
      { type: 'gotoRemote', file: 'a.pdf', dest: { name: 'Chapter' }, newWindow: true },
      { type: 'gotoRemote', file: 'a.pdf', dest: { key: 'Chapter' } },
      { type: 'gotoRemote', file: 'b.pdf', dest: { key: '資料' } },
      { type: 'gotoRemote', file: 'c.pdf', dest: { key: new Uint8Array([0xfe, 0xff, 0, 65, 99]) } },
    ];
    for (const action of actions) doc.Pages[0].AddLink({ rect, action });
    const saved = Document.Open(doc.Save());
    expect(raw(saved, 0).get('D')).toEqual(name('Chapter'));
    expect(raw(saved, 1).get('D')).toMatchObject({ kind: 'string' });
    saved.SetOutlines(actions.map((_, i) => ({ Title: String(i), Action: link(saved, i).Action })));
    const items = Document.Open(saved.Save()).GetOutlines();
    expect(items.map(i => i.Action)).toEqual(actions);
    expect(items.every(i => i.Dest === undefined)).toBe(true);
  });

  it('round-trips launch metadata, window preferences and field triggers without following paths', () => {
    const doc = pdf();
    const launch: LaunchAction = { type: 'launch', file, newWindow: true };
    const remote: GoToRemoteAction = { type: 'gotoRemote', file, dest: { key: 'Start' }, newWindow: false };
    const button = doc.Form.AddPushButton({ name: 'details', page: 1, rect, action: launch });
    button.SetActions({ validate: remote });
    doc.SetOpenAction({ type: 'launch', file: '資料.pdf', newWindow: false });
    const saved = Document.Open(doc.Save());
    const read = saved.Form.Get('details') as ButtonField;
    expect(read.Action).toEqual(launch);
    expect(read.Actions.validate).toEqual(remote);
    expect(saved.GetOpenAction()).toEqual({ kind: 'action', action: { type: 'launch', file: '資料.pdf', newWindow: false } });
    expect(saved.isModifiedInternal()).toBe(false);
  });

  it('reads an indirect imported Windows file entry and leaves unmodelled launch parameters opaque', () => {
    const doc = pdf();
    const win: PdfDict = new Map([['F', doc.allocObject({ kind: 'string', bytes: Buffer.from('report.pdf') })]]);
    const action: PdfDict = new Map<string, PdfObject>([['S', name('Launch')], ['Win', doc.allocObject(win)]]);
    doc.catalog().set('OpenAction', action);
    expect(Document.Open(doc.Save()).GetOpenAction()).toEqual({ kind: 'action', action: { type: 'launch', file: 'report.pdf' } });
    action.delete('Win');
    action.set('F', new Map([['Win', win]]));
    expect(doc.GetOpenAction()).toEqual({ kind: 'action', action: { type: 'launch', file: 'report.pdf' } });
    win.set('P', { kind: 'string', bytes: Buffer.from('extra') });
    expect(doc.GetOpenAction()).toBeUndefined();
  });

  it('raises the effective version for Unicode file specifications only after successful installation', () => {
    const doc = pdf();
    doc.setHeaderVersion('1.4');
    const action: LaunchAction = { type: 'launch', file };
    expect(() => doc.SetOutlines([{ Title: 'Valid', Action: action }, { Title: 'Invalid', Dest: { page: 9 } }])).toThrow();
    expect(doc.Version).toBe('1.4');
    doc.SetOutlines([{ Title: 'Details', Action: action }]);
    expect(Document.Open(doc.Save()).Version).toBe('1.7');
  });

  it('rejects invalid operands before modifying the document', () => {
    const doc = pdf();
    const base = { type: 'gotoRemote', file: 'a.pdf', dest: { page: 1 } };
    for (const action of [
      ...[0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1].map(page => ({ ...base, dest: { page } })),
      { ...base, dest: { name: '資料' } }, { ...base, dest: { page: 1, key: 'both' } },
      { ...base, dest: { page: 1, view: { type: 'FitH', top: NaN } } },
      { ...base, dest: { name: '' } }, { ...base, dest: { page: 1, view: { type: 'XYZ', zoom: 'bad' } } },
      { ...base, file: '' }, { ...base, file: { Desc: 'no path' } }, { ...base, newWindow: 'true' },
      { type: 'launch', file: { UF: '' } }, { type: 'launch' }, { type: 'launch', file, newWindow: 1 },
    ]) {
      expect(() => doc.Pages[0].AddLink({ rect, action: action as never })).toThrow();
    }
    expect(doc.Pages[0].Annotations).toHaveLength(0);
    expect(doc.isModifiedInternal()).toBe(false);
  });

  it('retains the remote target after merging with another document', () => {
    const doc = pdf();
    const action: GoToRemoteAction = { type: 'gotoRemote', file: 'manual.pdf', dest: { page: 1, view: { type: 'Fit' } } };
    doc.Pages[0].AddLink({ rect, action });
    const merged = Document.Open(Document.Merge(pdf(), doc).Save());
    expect((merged.Pages[1].Annotations[0] as LinkAnnotation).Action).toEqual(action);
  });

  it('keeps malformed remote actions opaque', () => {
    const doc = pdf();
    const act = new Map<string, PdfObject>([['S', name('GoToR')], ['F', { kind: 'string', bytes: Buffer.from('a.pdf') }]]);
    doc.catalog().set('OpenAction', act);
    const invalid: PdfObject[] = [null, name(''), { kind: 'string', bytes: new Uint8Array() },
      [doc.pageRef(1), name('Fit')], [-1, name('Fit')], [0, name('FitV')], [0, name('Bad')]];
    for (const dest of invalid) {
      act.set('D', dest);
      expect(doc.GetOpenAction()).toBeUndefined();
    }
    act.set('D', name('Start'));
    act.set('NewWindow', 1);
    expect(doc.GetOpenAction()).toBeUndefined();
    act.delete('NewWindow');
    act.delete('F');
    expect(doc.GetOpenAction()).toBeUndefined();
  });
});
