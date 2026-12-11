import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Document } from '../src/document.js';
import { PageFormat } from '../src/pageformat.js';
import { parseContentStream } from '../src/content.js';
import { placeElements } from '../src/flowplace.js';
import type { Page } from '../src/page.js';

type Rect = [number, number, number, number];
const oracle = JSON.parse(readFileSync(new URL('./fixtures/css-grid/goldens.json', import.meta.url), 'utf8')) as {
  chrome: string;
  cases: { id: string; container: string; items: string[]; rects: Rect[] }[];
  inlineCases: { id: string; html: string; items: string[]; rects: Rect[] }[];
};
const colors = ['red', 'lime', 'blue', 'magenta'];
const rgb = ['1,0,0', '0,1,0', '0,0,1', '1,0,1'];
const head = '<!doctype html><style>html,body{margin:0}</style>';
const px = 0.75;

function render(html: string, width: number, height: number, tagged = false) {
  const doc = Document.New();
  const report = doc.AddHtml(head + html, {
    format: PageFormat.custom(width * px, height * px), tagged,
    marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0,
  });
  return { doc, report };
}

function painted(page: Page, height: number): Map<number, Rect> {
  const rects = new Map<number, Rect>();
  const ops = parseContentStream(page.Contents);
  for (let i = 1; i < ops.length; i++) {
    if (ops[i - 1].operator !== 'rg' || ops[i].operator !== 're') continue;
    const color = rgb.indexOf(ops[i - 1].operands.join(','));
    if (color < 0) continue;
    expect(rects.has(color), colors[color]).toBe(false);
    const [x, y, w, h] = ops[i].operands as number[];
    rects.set(color, [x / px, height - (y + h) / px, w / px, h / px]);
  }
  return rects;
}

describe('print grid geometry measured by Chrome', () => {
  expect(oracle.chrome).toMatch(/^Chrome\//);
  for (const fx of oracle.cases) {
    it(fx.id, () => {
      const items = fx.items.map((style, i) =>
        `<span style="background-color:${colors[i]};${style}"></span>`).join('');
      const { doc, report } = render(`<div style="display:grid;${fx.container}">${items}</div>`, 320, 260);
      expect(report.unsupported).toEqual([]);
      expect(report.skipped).toEqual([]);
      expect(doc.Pages).toHaveLength(1);
      const actual = painted(doc.Pages[0], 260);
      expect(actual.size).toBe(fx.rects.length);
      for (const [i, expected] of fx.rects.entries()) {
        expect(actual.has(i), colors[i]).toBe(true);
        for (const [coordinate, value] of expected.entries()) {
          expect(Math.abs(actual.get(i)![coordinate] - value), `${colors[i]} coordinate ${coordinate}`).toBeLessThan(0.025);
        }
      }
    });
  }
  for (const fx of oracle.inlineCases) {
    it(fx.id, () => {
      const { doc, report } = render(fx.html, 320, 260);
      expect(report.unsupported).toEqual([]);
      expect(report.skipped).toEqual([]);
      const actual = painted(doc.Pages[0], 260);
      expect(actual.size).toBe(fx.rects.length);
      for (const [i, expected] of fx.rects.entries()) {
        const color = colors.indexOf(fx.items[i]);
        for (const [coordinate, value] of expected.entries()) {
          expect(Math.abs(actual.get(color)![coordinate] - value), `${fx.items[i]} coordinate ${coordinate}`).toBeLessThan(0.025);
        }
      }
    });
  }
});

it('aligns the inline grid baseline and link rectangle with the surrounding line', () => {
  const { doc, report } = render('<div style="font-size:12px;line-height:16px">Before '
    + '<span style="display:inline-grid;background:red;padding:2px 3px">'
    + '<a href="https://example.com" style="font-size:18px">Inside</a></span> After</div>', 240, 100);
  expect(report.unsupported).toEqual([]);
  expect(report.skipped).toEqual([]);
  const page = doc.Pages[0];
  const fragments = page.GetTextFragments();
  const find = (s: string) => fragments.find(f => f.text.trim() === s)!;
  expect(find('Inside').quad[0]).toBeGreaterThan(find('Before').quad[0]);
  expect(find('Inside').quad[2]).toBeLessThan(find('After').quad[0]);
  expect(find('Inside').quad[1]).toBeCloseTo(find('Before').quad[1], 5);
  expect(find('After').quad[1]).toBeCloseTo(find('Before').quad[1], 5);
  expect(page.Annotations.map(a => a.Subtype)).toEqual(['Link']);
  expect(page.Annotations[0].Rect?.[0]).toBeCloseTo(find('Inside').quad[0], 5);
});

it('tags a grid and its link when it is the only inline content', () => {
  const doc = Document.New();
  doc.AddHtml('<p><span style="display:inline-grid;background:red"><a href="https://example.com">Link</a></span></p>',
    { tagged: true });
  const paragraph = doc.GetStructTree()!.Children[0].Children.find(child => child.Type === 'P')!;
  expect(paragraph.Children.map(child => child.Type)).toEqual(['Span']);
  expect(paragraph.Children[0].Children.map(child => child.Type)).toEqual(['Link']);
  expect(doc.ValidatePdfUa().Issues.filter(issue => issue.rule === 'UntaggedContent')).toEqual([]);
});

it('uses the first item in grid order for an inline grid baseline', () => {
  const { doc } = render('<div style="font:12px/16px monospace">Before '
    + '<span style="display:inline-grid;grid-template-columns:55px 55px;grid-template-rows:32px">'
    + '<span style="grid-row:1;grid-column:2;padding-top:10px">Right</span>'
    + '<span style="grid-row:1;grid-column:1">Left</span></span> After</div>', 240, 100);
  const fragments = doc.Pages[0].GetTextFragments();
  const baseline = (s: string) => fragments.find(f => f.text.trim() === s)!.quad[1];
  expect(baseline('Left')).toBeCloseTo(baseline('Before'), 5);
  expect(baseline('Right')).toBeCloseTo(baseline('Before') - 7.5, 5);
});

describe('short grid rows printed by Chrome', () => {
  const firstRow = [[0, [0, 0, 60, 45]], [1, [65, 0, 60, 45]]];
  const splitRows = [
    [...firstRow, [2, [0, 50, 60, 20]], [3, [65, 50, 60, 20]]],
    [[2, [0, 0, 60, 25]], [3, [65, 0, 60, 25]]],
  ];
  const cases = [
    {
      fixture: 'empty',
      rects: splitRows,
      text: [[], []],
    },
    {
      fixture: 'text',
      rects: splitRows,
      text: [[['First', 0], ['Right', 65], ['Blue1', 0], ['Pink', 65]], [['Blue2', 0]]],
    },
    {
      fixture: 'deferred',
      rects: [firstRow, [[2, [0, 0, 60, 45]], [3, [65, 0, 60, 45]]]],
      text: [[['First', 0], ['Right', 65]], [['Blue', 0], ['Pink', 65]]],
    },
    {
      fixture: 'aligned',
      rects: [[], [[2, [0, 5, 125, 20]]]],
      text: [[['Lead', 0]], [['One', 0], ['After', 0]]],
    },
    {
      fixture: 'border',
      rects: [[[2, [0, 30, 125, 37]]], [[2, [0, 0, 125, 5]], [0, [0, 0, 125, 5]]]],
      text: [[['Lead', 0], ['One', 0]], [['After', 0]]],
    },
    {
      fixture: 'top-border',
      rects: [[], [[2, [0, 0, 60, 45]], [0, [0, 0, 60, 8]], [1, [60, 0, 65, 45]]]],
      text: [[['Lead', 0]], []],
    },
  ];

  it.each(cases)('matches the $fixture row fixture', ({ fixture, rects, text }) => {
    const body = readFileSync(new URL(`./fixtures/css-grid/short-row-${fixture}.html`, import.meta.url), 'utf8');
    const { doc, report } = render('<style>body{font:12px/20px Arial}</style>' + body, 125, 70);
    expect(report.skipped).toEqual([]);
    expect(report.unsupported).toEqual([]);
    expect(doc.Pages.map(page => [...painted(page, 70)])).toEqual(rects);
    expect(doc.Pages.map(page => page.GetTextFragments().map(f => [f.text, f.quad[0] / px]))).toEqual(text);
  });

  const shortRow = readFileSync(new URL('./fixtures/css-grid/short-row-text.html', import.meta.url), 'utf8');
  const original = '<div>Blue1</div><div>Blue2</div>';
  const lineText = (count: number) => Array.from({ length: count }, (_, i) => `Blue${i + 1}`).join('<br>');
  const grid = (style: string, content: string, rows = '45px 45px') => shortRow
    .replace('grid-auto-rows:45px', `grid-template-rows:${rows}`)
    .replace('background:blue;', `background:blue;${style}`)
    .replace(original, content);
  const print = (body: string, height = 70, tagged = false) => {
    const { doc, report } = render('<style>body{font:12px/20px Arial}</style>' + body, 125, height, tagged);
    expect(report.unsupported).toEqual([]);
    expect(report.skipped).toEqual([]);
    return doc;
  };
  const pageText = (doc: Document) => doc.Pages.map(page => page.GetTextFragments().map(f => f.text));

  it.each([
    ['break-inside:avoid;', 'Blue', ['Blue']],
    ['break-inside:avoid-page;', 'Blue', ['Blue']],
    ['page-break-inside:avoid;', 'Blue', ['Blue']],
    ['', `<div style="break-inside:avoid">${original}</div>`, ['Blue1', 'Blue2']],
    ['', lineText(2), ['Blue1', 'Blue2']],
    ['', '<div style="font-family:monospace">Blue1 Blue2</div>', ['Blue1', 'Blue2']],
  ])('moves a row with an avoided break or a two-line paragraph (%s)', (style, content, kept) => {
    const doc = print(grid(style, content));
    expect(doc.Pages.map(page => [...painted(page, 70)])).toEqual([
      firstRow, [[2, [0, 0, 60, 45]], [3, [65, 0, 60, 45]]],
    ]);
    expect(pageText(doc)).toEqual([['First', 'Right'], [...kept, 'Pink']]);
  });

  it('uses inherited and authored line counts for grid items', () => {
    const relaxed = print('<style>body{orphans:1;widows:1}</style>' + grid('', lineText(2)));
    expect(pageText(relaxed)).toEqual([['First', 'Right', 'Blue1', 'Pink'], ['Blue2']]);
    const starts = print(grid('orphans:3;widows:1;', lineText(3), '25px 60px'));
    expect(pageText(starts)).toEqual([['First', 'Right'], ['Blue1', 'Blue2', 'Blue3', 'Pink']]);
    const ends = print(grid('', lineText(4), '5px 80px'));
    expect(pageText(ends)).toEqual([['First', 'Right', 'Blue1', 'Blue2', 'Pink'], ['Blue3', 'Blue4']]);
  });

  const listText = (content: string, style = '') =>
    `<ul style="margin:0;padding-left:13px"><li style="${style}">${content}</li></ul>`;

  it('moves a two-line list item and its grid peer with default line counts', () => {
    const doc = print(grid('', listText(lineText(2))));
    expect(doc.Pages.map(page => [...painted(page, 70)])).toEqual([
      firstRow, [[2, [0, 0, 60, 45]], [3, [65, 0, 60, 45]]],
    ]);
    expect(pageText(doc)).toEqual([['First', 'Right'], ['Blue1', 'Blue2', 'Pink']]);
  });

  it('uses an authored orphan count on a list item', () => {
    const doc = print('<style>body{orphans:1;widows:1}</style>'
      + grid('', listText(lineText(3), 'orphans:3'), '25px 60px'));
    expect(pageText(doc)).toEqual([['First', 'Right'], ['Blue1', 'Blue2', 'Blue3', 'Pink']]);
  });

  it('honors inherited widows and keeps one marker and body across the list item split', () => {
    const doc = print('<style>body{orphans:1;widows:2}</style>'
      + grid('', listText(lineText(3)), '25px 60px'), 70, true);
    expect(pageText(doc)).toEqual([['First', 'Right', 'Blue1', 'Pink'], ['Blue2', 'Blue3']]);

    const lists = doc.GetStructTree()!.Children[0].Children.filter(child => child.Type === 'L');
    expect(lists).toHaveLength(1);
    expect(lists[0].Children.map(child => child.Type)).toEqual(['LI']);
    const [label, body] = lists[0].Children[0].Children;
    expect([label.Type, body.Type]).toEqual(['Lbl', 'LBody']);
    expect(label.ActualText).toBe('•');
    expect(label.ContentItems.map(item => item.page?.Number)).toEqual([1]);
    expect(body.GetText().split(/\s+/)).toEqual(['Blue1', 'Blue2', 'Blue3']);
    expect([...new Set(body.ContentItems.map(item => item.page?.Number))]).toEqual([1, 2]);
  });

  it('moves a paragraph after a sibling that already fits the row fragment', () => {
    const doc = print(grid('', `<div>Intro</div><div>${lineText(2)}</div>`, '25px 65px'));
    expect(pageText(doc)).toEqual([['First', 'Right', 'Intro', 'Pink'], ['Blue1', 'Blue2']]);
  });

  it('starts a grid row beside a stretched peer before an inner forced break', () => {
    const target = '<div>Blue2</div>';
    expect(shortRow).toContain(target);
    const doc = print(shortRow.replace(target, '<div style="break-before:page">Blue2</div>'));
    expect(doc.Pages.map(page => [...painted(page, 70)])).toEqual(splitRows);
    expect(pageText(doc)).toEqual([['First', 'Right', 'Blue1', 'Pink'], ['Blue2']]);
  });

  it('lets an explicit break override avoidance on its ancestor', () => {
    const body = grid('', '<div style="break-inside:avoid"><div>Blue1</div>'
      + '<div style="break-before:page">Blue2</div></div>');
    const doc = print(body.replace('display:grid;', 'display:grid;align-items:start;'));
    expect(pageText(doc)).toEqual([['First', 'Right', 'Blue1', 'Pink'], ['Blue2']]);
  });

  it('makes progress through oversized avoided rows and short pages', () => {
    const tall = print(grid('break-inside:avoid;', lineText(5), '45px 100px'));
    expect(pageText(tall)).toEqual([['First', 'Right'], ['Blue1', 'Blue2', 'Blue3', 'Pink'], ['Blue4', 'Blue5']]);
    const short = print(grid('', lineText(4), '10px 80px'), 25);
    expect(pageText(short).flat()).toEqual(['First', 'Right', 'Blue1', 'Pink', 'Blue2', 'Blue3', 'Blue4']);
    const aligned = print(grid('margin-top:5px;', `<div style="break-inside:avoid">${lineText(4)}</div>`, '10px 80px'), 25);
    expect(pageText(aligned)).toEqual([['First', 'Right'], ['Blue1', 'Pink'], ['Blue2'], ['Blue3'], ['Blue4']]);
  });
});

describe('visible content overflow in fixed grid tracks', () => {
  const lines = (count: number) => Array.from({ length: count }, (_, i) => `<div>Blue${i + 1}</div>`).join('');
  const markup = (lead: number, row: number, count: number, style = '', tracks = `${row}px`) =>
    '<style>body{font:12px/20px Arial}</style>'
    + (lead > 0 ? `<div style="line-height:${lead}px">Lead</div>` : '')
    + `<div style="display:grid;grid-template-columns:60px 1fr;grid-template-rows:${tracks};gap:5px">`
    + `<div style="background:blue;${style}">${lines(count)}</div><div style="background:magenta">Pink</div></div>`
    + '<div style="background:lime"><div>After</div></div>';
  const names = (doc: Document) => doc.Pages.map(page => page.GetTextFragments().map(f => f.text).sort());

  function expectBackgroundBeforeText(page: Page, precedingText = 0) {
    const ops = parseContentStream(page.Contents);
    const greenFill = ops.findIndex((op, i) => op.operator === 'f' && ops[i - 1]?.operator === 're'
      && ops[i - 2]?.operator === 'rg' && ops[i - 2].operands.join(',') === '0,1,0');
    expect(greenFill).toBeGreaterThanOrEqual(0);
    const text = ops.flatMap((op, i) => op.operator === 'BT' ? [i] : []);
    if (precedingText > 0) expect(greenFill).toBeGreaterThan(text[precedingText - 1]);
    expect(text[precedingText]).toBeGreaterThan(greenFill);
  }

  it('paints overflow above the next block background after a 5px row continuation', () => {
    const { doc, report } = render(markup(30, 45, 4), 125, 70);
    expect(report.skipped).toEqual([]);
    expect(doc.Pages.map(page => [...painted(page, 70)].sort(([a], [b]) => a - b))).toEqual([
      [[2, [0, 30, 60, 40]], [3, [65, 30, 60, 40]]],
      [[1, [0, 5, 125, 20]], [2, [0, 0, 60, 5]], [3, [65, 0, 60, 5]]],
    ]);
    expect(doc.Pages[1].GetTextFragments().map(f => f.text)).toEqual(['Blue3', 'Blue4', 'After']);
    expectBackgroundBeforeText(doc.Pages[1]);
    expect(names(doc)[0]).toEqual(['Blue1', 'Blue2', 'Lead', 'Pink']);
  });

  it('keeps a child background above its continued grid item frame', () => {
    const html = markup(30, 45, 4).replace('<div>Blue3</div>', '<div style="background:red">Blue3</div>');
    const { doc } = render(html, 125, 70);
    const ops = parseContentStream(doc.Pages[1].Contents);
    // The full-width fills are the block and item frames.
    const frames = ops.flatMap((op, i) => op.operator === 're' && Number(op.operands[2]) >= 60 * px
      && ops[i - 1]?.operator === 'rg' ? [ops[i - 1].operands.join(',')] : []);
    expect(frames).toEqual(['0,1,0', '0,0,1', '1,0,0', '1,0,1']);
    expect(doc.Pages[1].GetTextFragments().map(f => f.text)).toEqual(['Blue3', 'Blue4', 'After']);
  });

  it.each(['relative', 'absolute'])('composes overflow within a container with position:%s', position => {
    const html = `<div style="position:${position};top:0;left:0;width:125px">`
      + markup(0, 20, 4) + '</div><div>Visible</div>';
    const { doc } = render(html, 125, 100);
    expect(doc.Pages[0].GetTextFragments().map(f => f.text)).toEqual([
      'Visible', 'Blue1', 'Blue2', 'Blue3', 'Blue4', 'Pink', 'After',
    ]);
    expectBackgroundBeforeText(doc.Pages[0], 1);
  });

  it('continues ink on later pages when the row and its next sibling fit on page one', () => {
    const { doc, report } = render(markup(20, 25, 5), 125, 70);
    expect(report.skipped).toEqual([]);
    expect(painted(doc.Pages[0], 70).get(1)).toEqual([0, 45, 125, 20]);
    expect(names(doc)).toEqual([['After', 'Blue1', 'Blue2', 'Lead', 'Pink'], ['Blue3', 'Blue4', 'Blue5']]);
    expect([...painted(doc.Pages[1], 70)]).toEqual([]);
  });

  it('finishes the row border before the remaining text', () => {
    const { doc } = render(markup(30, 45, 8, 'border-top:2px solid red;border-bottom:3px solid lime;'), 125, 70);
    expect(doc.Pages[1].GetTextFragments().some(f => f.text === 'After')).toBe(true);
    const ops = parseContentStream(doc.Pages[1].Contents);
    const bottomBorder = ops.find(({ operator, operands }, i) => operator === 're'
      && ops[i - 1]?.operands.join(',') === '0,1,0' && operands[2] === 45);
    expect(bottomBorder?.operands).toEqual([0, 48.75, 45, 2.25]);
    expect([...painted(doc.Pages[2], 70)]).toEqual([]);
  });

  function edgeInk(page: Page, row: number) {
    const { data, stride } = page.ToPixels({ width: 125, height: 70 });
    return [0, 65].map(x =>
      Array.from({ length: 5 }, (_, i) => row + i).some(y =>
        Array.from({ length: 30 }, (_, i) => y * stride + 4 * (x + i))
          .some(i => data[i] < 60 && data[i + 1] < 60 && data[i + 2] < 60)));
  }

  it.each([60, 65])('paints the first line at the page edge after a %ipx lead', lead => {
    const { doc, report } = render(markup(lead, 5, 4), 125, 70, true);
    expect(report.skipped).toEqual([]);
    expect(doc.Pages.map(page => [...painted(page, 70)].sort(([a], [b]) => a - b))).toEqual([
      [[2, [0, lead, 60, 5]], [3, [65, lead, 60, 5]]],
      [[1, [0, 0, 125, 20]]],
    ]);
    const [first, second] = doc.Pages;
    expect(first.GetTextFragments().map(f => f.text)).toEqual(lead === 60 ? ['Lead', 'Blue1', 'Pink'] : ['Lead']);
    const fragments = second.GetTextFragments();
    expect(fragments.map(f => f.text)).toEqual(['Blue1', 'Pink', 'Blue2', 'Blue3', 'Blue4', 'After']);
    for (const [word, y] of [
      ['Blue1', lead - 56], ['Pink', lead - 56], ['Blue2', 14], ['Blue3', 34], ['Blue4', 54], ['After', 14],
    ] as const) {
      const text = fragments.find(f => f.text === word)!;
      expect(70 - text.quad[1] / px, word).toBeCloseTo(y, 4);
    }
    expect(edgeInk(first, 65)).toEqual([lead === 60, lead === 60]);
    expect(edgeInk(second, 0)).toEqual([true, true]);
    expect(Document.Open(doc.Save()).GetStructTree()!.GetText().split('\n')).toEqual([
      'Lead', 'Blue1', 'Blue2', 'Blue3', 'Blue4', 'Pink', 'After',
    ]);
  });

  it.each(['position:relative;', 'z-index:5;'])('keeps clipped grid ink in its paint layer with %s', style => {
    const cover = '<svg width="60" height="20"><rect width="60" height="20" fill="#ffff00"/></svg>';
    const { doc } = render(markup(65, 5, 4, style).replace('After', cover), 125, 70);
    const second = doc.Pages[1];
    expect(edgeInk(second, 0)[0]).toBe(true);
    expect(edgeInk(second, 10)[0]).toBe(true);
    expect(second.GetTextFragments().map(f => f.text).filter(text => text.startsWith('Blue'))).toEqual([
      'Blue1', 'Blue2', 'Blue3', 'Blue4',
    ]);
  });

  function expectDeferredShortRow(doc: Document, pageTwo: string[], pageThree: string[]) {
    // Chrome 159 puts both frames at the top of page two. The following
    // block starts after the 5px track while the grid text can keep overflowing.
    expect(names(doc)).toEqual([['Lead'], pageTwo, pageThree]);
    expect(doc.Pages.map(page => [...painted(page, 70)].sort(([a], [b]) => a - b))).toEqual([
      [],
      [[1, [0, 5, 125, 20]], [2, [0, 0, 60, 5]], [3, [65, 0, 60, 5]]],
      [],
    ]);
    const text = doc.Pages[1].GetTextFragments();
    for (const [label, baseline] of [['Blue1', 14], ['Pink', 14], ['After', 19]] as const) {
      expect(70 - text.find(f => f.text === label)!.quad[1] / px, label).toBeCloseTo(baseline, 4);
    }
  }

  it.each([45, 60, 65])('defers a short grid row with a multiline paragraph after a %ipx lead', lead => {
    const html = markup(lead, 5, 4).replace(lines(4), '<div>Blue1<br>Blue2<br>Blue3<br>Blue4</div>');
    const { doc } = render(html, 125, 70);
    expectDeferredShortRow(doc, ['After', 'Blue1', 'Blue2', 'Pink'], ['Blue3', 'Blue4']);
  });

  it.each(['Blue1', 'Pink'])('defers both frames when %s avoids a break at the grid edge', label => {
    const grid = markup(60, 5, 4);
    const html = label === 'Blue1'
      ? grid.replace('<div>Blue1</div>', '<div style="break-inside:avoid">Blue1</div>')
      : grid.replace('>Pink</div>', '><div style="break-inside:avoid">Pink</div></div>');
    const { doc } = render(html, 125, 70);
    expectDeferredShortRow(doc, ['After', 'Blue1', 'Blue2', 'Blue3', 'Pink'], ['Blue4']);
  });

  it('keeps the short row when the child that avoids a break can fit', () => {
    const html = markup(45, 5, 4).replace('<div>Blue1</div>', '<div style="break-inside:avoid">Blue1</div>');
    const { doc } = render(html, 125, 70);
    expect(names(doc)).toEqual([['After', 'Blue1', 'Lead', 'Pink'], ['Blue2', 'Blue3', 'Blue4']]);
    expect([...painted(doc.Pages[0], 70)].sort(([a], [b]) => a - b)).toEqual([
      [1, [0, 50, 125, 20]], [2, [0, 45, 60, 5]], [3, [65, 45, 60, 5]],
    ]);
  });

  it('lets a tiny aligned track overflow into following pages', () => {
    const { doc, report } = render(markup(0, 10, 4, 'margin-top:5px;', '10px 80px'), 125, 25);
    expect(report.skipped).toEqual([]);
    expect(names(doc)).toEqual([['Blue1', 'Pink'], ['Blue2'], ['Blue3'], ['Blue4'], ['After']]);
    expect(painted(doc.Pages[0], 25).get(2)).toEqual([0, 5, 60, 5]);
    expect(painted(doc.Pages[4], 25).get(1)).toEqual([0, 0, 125, 20]);
  });

  it('lets a zero-height track paint its text without advancing the next block', () => {
    const { doc } = render(markup(30, 0, 4), 125, 70);
    expect(names(doc)).toEqual([['After', 'Blue1', 'Blue2', 'Lead', 'Pink'], ['Blue3', 'Blue4']]);
    expect([...painted(doc.Pages[0], 70)]).toEqual([[1, [0, 30, 125, 20]]]);
    expectBackgroundBeforeText(doc.Pages[0]);
  });

  it('returns just the extra ink when the row fits a caller-owned rectangle', () => {
    const doc = Document.New();
    const format = PageFormat.custom(200, 150);
    const { page: first } = doc.AddPage(format);
    const { remainder, skipped } = first.AddHtml(head + markup(20, 25, 5), [10, 30, 125 * px, 70 * px]);
    expect(skipped).toEqual([]);
    const { page: second } = doc.AddPage(format);
    expect(placeElements(doc, second, remainder, [30, 50, 125 * px, 70 * px]).remainder).toEqual([]);
    expect(names(doc)).toEqual([['After', 'Blue1', 'Blue2', 'Lead', 'Pink'], ['Blue3', 'Blue4', 'Blue5']]);
    expect(second.GetTextFragments()[0].quad[0]).toBeCloseTo(30);
  });
});

it('splits rows crossed by a spanning item even when they fit a fresh page', () => {
  const { doc, report } = render('<div style="display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:25px;gap:5px">'
    + '<span style="grid-column:span 2;background:red"></span>'
    + '<span style="grid-row:span 2;background:lime"></span>'
    + '<span style="background:blue"></span><span style="background:magenta"></span></div>', 125, 65);
  expect(report.skipped).toEqual([]);
  expect(doc.Pages).toHaveLength(2);
  expect([...painted(doc.Pages[0], 65)]).toEqual([
    [0, [0, 0, 125, 25]], [1, [0, 30, 60, 35]], [2, [65, 30, 60, 25]], [3, [65, 60, 60, 5]],
  ]);
  expect([...painted(doc.Pages[1], 65)]).toEqual([[1, [0, 0, 60, 20]], [3, [65, 0, 60, 20]]]);
});

it('preserves a page boundary between an empty explicit track and an occupied row', () => {
  const { doc, report } = render('<div style="display:grid;grid-template-rows:50px 50px;row-gap:5px">'
    + '<span style="grid-row:2;background:red"><b>Second row</b></span></div>', 180, 70);
  expect(report.skipped).toEqual([]);
  expect(doc.Pages).toHaveLength(2);
  expect(doc.Pages[0].GetText()).toBe('');
  expect(doc.Pages[1].GetText()).toContain('Second row');
  expect(painted(doc.Pages[1], 70).get(0)).toEqual([0, 0, 180, 50]);
});

it('measures wrapping before sizing an automatic row', () => {
  const { doc, report } = render('<div style="display:grid;grid-template-columns:52px 1fr;gap:7px">'
    + '<span>Alpha beta gamma delta</span><span>Right</span>'
    + '<span style="grid-column:span 2;height:18px;background:red"></span></div>', 180, 130);
  expect(report.skipped).toEqual([]);
  expect(doc.Pages[0].GetText()).toContain('gamma');
  const [x, y, w, h] = painted(doc.Pages[0], 130).get(0)!;
  expect([x, w, h]).toEqual([0, 180, 18]);
  expect(y).toBeGreaterThan(45);
});

it('keeps fractional tracks within the grid when an unbreakable item spans them', () => {
  const { doc } = render('<div style="display:grid;width:140px;grid-template-columns:1fr 1fr;grid-auto-rows:25px">'
    + '<span style="grid-column:span 2;background:red"><b>LongLongVeryLongUnbrokenWord</b></span>'
    + '<span style="background:lime"></span><span style="background:blue"></span></div>', 180, 130);
  const rects = painted(doc.Pages[0], 130);
  expect(rects.get(0)).toEqual([0, 0, 140, 25]);
  expect(rects.get(1)).toEqual([0, 25, 70, 25]);
  expect(rects.get(2)).toEqual([70, 25, 70, 25]);
});

it('lets an explicit min-content track minimum exceed its stated maximum', () => {
  const { doc } = render('<div style="display:grid;width:250px;grid-template-columns:minmax(min-content,30px) 1fr;grid-auto-rows:25px">'
    + '<span style="background:red"><b>LongUnbrokenWord</b></span><span style="background:lime"></span></div>', 300, 130);
  const rects = painted(doc.Pages[0], 130);
  const firstWidth = rects.get(0)![2];
  expect(firstWidth).toBeGreaterThan(100);
  expect(rects.get(1)![0]).toBeCloseTo(firstWidth, 5);
  expect(rects.get(1)![2] + firstWidth).toBeCloseTo(250, 5);
});

it('places anonymous text, nested flex, and active links through Page.AddHtml', () => {
  const doc = Document.New();
  const { page } = doc.AddPage(PageFormat.custom(240, 150));
  const placed = page.AddHtml(head + '<style>@media print { section { display:grid;grid-template-columns:70px 1fr;gap:10px } }</style>'
    + '<section>Intro<div style="display:flex;gap:15px">'
    + '<a href="https://example.com">Link</a><span>Nested</span></div></section>', [0, 0, 240, 150]);
  expect(placed.remainder).toEqual([]);
  expect(placed.unsupported).toEqual([]);
  expect(placed.skipped).toEqual([]);
  expect(page.GetText()).toContain('Intro');
  expect(page.GetText()).toContain('Nested');
  expect(page.Annotations.map((a) => a.Subtype)).toEqual(['Link']);
  const fragments = page.GetTextFragments();
  expect(fragments.find((f) => f.text.includes('Link'))?.quad[0]).toBeCloseTo(80 * px, 6);
});

it('uses the intrinsic track width for an auto-width floating grid', () => {
  const { doc, report } = render('<div style="float:left;display:grid;grid-template-columns:60px 60px;grid-template-rows:30px">'
    + '<span style="background:red"></span><span style="background:lime"></span></div>'
    + '<div>Text beside the grid</div>', 320, 100);
  expect(report.skipped).toEqual([]);
  expect([...painted(doc.Pages[0], 100)]).toEqual([[0, [0, 0, 60, 30]], [1, [60, 0, 60, 30]]]);
  expect(doc.Pages[0].GetTextFragments()[0].quad[0]).toBeCloseTo(120 * px, 6);
});

it('reports malformed and out-of-range track expressions without discarding content', () => {
  const { doc, report } = render('<div style="display:grid;grid-template-columns:repeat(10000000, 1fr)">'
    + '<span>First</span><span style="grid-column:span 0">Second</span></div>', 180, 130);
  expect(report.unsupported.map(({ property, reason }) => [property, reason]).sort()).toEqual([
    ['grid-column', 'unparsable-value'], ['grid-template-columns', 'unparsable-value'],
  ]);
  expect(doc.Pages[0].GetText()).toMatch(/First\s+Second/);
});
