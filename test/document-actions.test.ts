import { describe, expect, it } from 'vitest';
import { Document, type DocumentActions, type DocumentActionsUpdate } from '../src/index.js';
import { isRef, name, type PdfDict } from '../src/types.js';
import { buildDocumentActions } from './helpers/build-document-actions.js';

const js = (script: string) => ({ type: 'javascript' as const, script });
const events = ['WC', 'WS', 'DS', 'WP', 'DP'] as const;
const removeAll: DocumentActionsUpdate = { WC: null, WS: null, DS: null, WP: null, DP: null };
const additional = (doc: Document) => doc.resolve(doc.catalog().get('AA')) as PdfDict;

describe.each([false, true])('catalog /AA (indirect = %s)', indirect => {
  it('reads all five PDF keys, including a stream, without modifying the input', () => {
    const doc = Document.Open(buildDocumentActions(indirect));
    const before = doc.Save();
    const actions: DocumentActions = doc.GetDocumentActions();
    expect(actions).toEqual({
      WC: js('before close'), WS: js('before save'), DS: js('after save'),
      WP: js('before print'), DP: js('after print'),
    });
    actions.WC!.script = 'edited snapshot';
    expect(doc.GetDocumentActions().WC).toEqual(js('before close'));
    expect(doc.Save()).toEqual(before);
  });

  it('writes each event without changing the open destination, scripts or private keys', () => {
    const doc = Document.Open(buildDocumentActions(indirect));
    const before = additional(doc);
    doc.SetDocumentActions({ WC: 'close', WS: js('save'), DS: 'saved', WP: 'print', DP: js('printed') });
    const saved = Document.Open(doc.Save());
    expect(saved.GetDocumentActions()).toEqual({
      WC: js('close'), WS: js('save'), DS: js('saved'), WP: js('print'), DP: js('printed'),
    });
    expect(saved.GetOpenAction()).toEqual({ kind: 'dest', dest: { page: 1, view: { type: 'Fit' } } });
    expect(saved.GetJavaScripts()).toEqual([{ name: 'init', script: 'named' }]);
    expect(isRef(additional(saved).get('Vendor'))).toBe(true);
    if (indirect) expect(doc.resolve(doc.catalog().get('Private'))).toBe(before);
    else expect(saved.catalog().get('Private')).toBe(true);
    expect(isRef(before.get('WC'))).toBe(true);
    saved.SetDocumentActions(removeAll);
    expect(saved.GetDocumentActions()).toEqual({});
    expect([...additional(Document.Open(saved.Save())).keys()]).toEqual(['Vendor']);
  });

  it('merges updates and leaves unmodelled actions and indirect siblings intact', () => {
    const doc = Document.Open(buildDocumentActions(indirect));
    additional(doc).set('DS', new Map([['S', name('Future')]]));
    const original = additional(doc).get('WC');
    doc.SetDocumentActions({ WS: null, WP: '新しい', DP: undefined });
    expect(additional(doc).get('WC')).toBe(original);
    const saved = Document.Open(doc.Save({ incremental: true }));
    expect(saved.GetDocumentActions()).toEqual({
      WC: js('before close'), WP: js('新しい'), DP: js('after print'),
    });
    expect((additional(saved).get('DS') as PdfDict).get('S')).toEqual(name('Future'));
    expect(additional(saved).has('WS')).toBe(false);
  });
});

it('rejects invalid updates atomically and leaves missing entries alone', () => {
  const doc = Document.New();
  doc.AddPage();
  doc.SetDocumentActions({ WC: null });
  expect(doc.catalog().has('AA')).toBe(false);
  expect(doc.GetDocumentActions()).toEqual({});
  doc.SetDocumentActions({ WC: 'keep' });
  const before = doc.Save();
  expect(() => doc.SetDocumentActions({ WC: null, DP: '' })).toThrow(TypeError);
  expect(() => doc.SetDocumentActions({ WC: 'changed', WS: js('') })).toThrow(TypeError);
  expect(() => doc.SetDocumentActions({ WS: { type: 'reset' } } as never)).toThrow(TypeError);
  expect(doc.Save()).toEqual(before);
  doc.SetDocumentActions({ WC: null });
  expect(Document.Open(doc.Save()).catalog().has('AA')).toBe(false);
});

it('only installs script text supplied on the update itself', () => {
  const doc = Document.New();
  doc.AddPage();
  const update: DocumentActionsUpdate = Object.create({ WC: 'inherited();' });
  update.WS = 'explicit();';
  doc.SetDocumentActions(update);
  expect(Document.Open(doc.Save()).GetDocumentActions()).toEqual({ WS: js('explicit();') });
});

it('raises an older document to PDF 1.4 only when binding an event', () => {
  const doc = Document.New();
  doc.AddPage();
  doc.setHeaderVersion('1.3');
  doc.SetDocumentActions({ DS: null });
  expect(doc.Version).toBe('1.3');
  doc.SetDocumentActions({ DP: 'afterPrint();' });
  expect(Document.Open(doc.Save()).Version).toBe('1.4');
});

it('keeps scripts inert across inspection, saving, opening, closing and sanitizing', () => {
  const marker = '__pdfDocumentActionRan';
  const doc = Document.New();
  doc.AddPage();
  doc.SetOpenAction(js('var opened = 1;'));
  doc.SetJavaScript('helper', 'function help() {}');
  try {
    for (const key of events) doc.SetDocumentActions({ [key]: `globalThis.${marker} = "${key}";` });
    const saved = Document.Open(doc.Save());
    doc.Close();
    expect(saved.ValidatePdfX('4').Errors.filter(e => e.rule === 'Actions')).toHaveLength(6);
    saved.Sanitize({ actions: false });
    expect(Object.keys(saved.GetDocumentActions()).sort()).toEqual([...events].sort());
    expect(saved.Sanitize().actions).toMatchObject({
      additionalActions: 1, openAction: true, documentJavaScripts: 1,
    });
    const clean = saved.Save();
    expect(Buffer.from(clean).toString('latin1')).not.toContain(marker);
    const reopened = Document.Open(clean);
    expect(reopened.GetDocumentActions()).toEqual({});
    expect(reopened.GetJavaScripts()).toEqual([]);
    expect(reopened.GetOpenAction()).toBeUndefined();
    saved.Close();
    expect(Reflect.has(globalThis, marker)).toBe(false);
  } finally {
    Reflect.deleteProperty(globalThis, marker);
  }
});
