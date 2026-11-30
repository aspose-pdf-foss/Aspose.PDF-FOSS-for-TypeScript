import { describe, expect, it } from 'vitest';
import { Document, PageFormat, createTable } from '../src/index.js';
import type { Undrawable } from '../src/textcoverage.js';
import { buildOtFontFor } from './helpers/build-sfnt.js';

function example() {
  const doc = Document.New(PageFormat.A4);
  const font = doc.AddFont(buildOtFontFor({ cmap: [[120, 1]] }), {
    shaper: ({ text }) => text === 'ab'
      ? [{ gid: 7, cluster: 0, xAdvance: 400, xOffset: 0, yOffset: 0 }] : undefined,
  });
  const reports: Undrawable[] = [];
  const opts = { font, onUndrawable: (u: Undrawable) => reports.push(u) };
  return { doc, opts, reports };
}

describe('caller shaper coverage in block layout', () => {
  const hyphenate = { mode: 'manual' as const };
  const withStructure = 'a\u00adb\nab';

  it.each(['paragraph', 'heading', 'list', 'code', 'table'])('reports the visible text for a %s', kind => {
    const { doc, opts, reports } = example();
    const flow = doc.NewFlow({ hyphenate });
    switch (kind) {
      case 'paragraph': flow.AddParagraph(withStructure, opts); break;
      case 'heading': flow.AddHeading(2, withStructure, { ...opts, hyphenate }); break;
      case 'list': flow.AddList([withStructure], opts); break;
      case 'code': flow.AddCodeBlock('ab\nab', opts); break;
      case 'table': {
        const table = createTable({ font: opts.font });
        table.addRow().addCell(withStructure, { hyphenate });
        flow.AddTable(table, { onUndrawable: opts.onUndrawable });
        break;
      }
    }
    flow.Render();
    const text = Document.Open(doc.Save()).Pages.map(page => page.GetText({ actualText: true })).join('\n');
    expect(text.match(/ab/g)).toHaveLength(2);
    expect(reports).toEqual([]);
  });

  it('retains soft hyphens in coverage when a paragraph disables the flow default', () => {
    const { doc, opts, reports } = example();
    doc.NewFlow({ hyphenate }).AddParagraph('a\u00adb', { ...opts, hyphenate: false });
    expect(reports).toEqual([{ all: true, lost: 'a\u00adb' }]);
  });
});
