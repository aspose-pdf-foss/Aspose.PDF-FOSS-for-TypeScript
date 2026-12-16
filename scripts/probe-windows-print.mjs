// Private fixture and output checks for probe-windows-print.ps1 (sxh9.9).
// No printer APIs here. Run after npm run build.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Document } from '../dist/index.js';

const [, , mode, dir] = process.argv;
const write = (file, bytes) => writeFileSync(join(dir, file), bytes, { flag: 'wx' });
const open = file => Document.Open(readFileSync(join(dir, file)));

function prepare() {
  const doc = Document.New();
  // Green and black at the ends expose off-by-one range errors. At 72 dpi
  // the 7 x 9 inch source exactly fills the probe's asymmetric Letter inset.
  for (const color of [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, 0, 0]]) {
    const { page } = doc.AddPage();
    page.MediaBox = [0, 0, 504, 648];
    page.Graphics().setFillColor(color).rect(0, 0, 504, 648).fill().apply();
  }
  write('source.pdf', doc.Save());
  const source = open('source.pdf');
  for (const page of source.Pages) write(page.Number + '.png', page.ToImage());

  // Portable alternative: two pages and a viewer hint, no spooler or
  // pre-expanded copies. These margins are in points and are symmetric.
  const portable = source.ExtractPages([2, 3]).NUp(1, 1, { pageSize: [612, 792], margin: 36 });
  portable.SetViewerPreferences({ numCopies: 2, printPageRange: [[1, 2]] });
  write('portable.pdf', portable.Save());
  const saved = open('portable.pdf');
  assert.equal(saved.Pages.length, 2);
  assert.equal(saved.GetViewerPreferences().numCopies, 2);
  assert.deepEqual(saved.GetViewerPreferences().printPageRange, [[1, 2]]);
  checkSheet(saved.Pages[0], 'red', [36, 49, 36, 49]);
  checkSheet(saved.Pages[1], 'blue', [36, 49, 36, 49]);
}

function checkSheet(page, color, expected) {
  const { width, height, data, stride } = page.ToPixels();
  assert.deepEqual([width, height], [612, 792], 'expected portrait Letter at 72 dpi');
  const center = 396 * stride + 306 * 4;
  const rgb = data.slice(center, center + 3);
  const channel = color === 'red' ? 0 : 2;
  assert.ok(rgb[channel] > 200 && rgb[1] < 55 && rgb[2 - channel] < 55,
    `sheet ${page.Number}: expected ${color}, saw ${rgb}`);

  // Measure white runs from all four edges, independently of driver settings.
  function inset(offset, step, limit) {
    for (let n = 0; n < limit; n++, offset += step) {
      if (data[offset + 1] < 128) return n;
    }
    throw new Error('missing colored area');
  }
  const margins = [
    inset(396 * stride, 4, width), inset(306 * 4, stride, height),
    inset(396 * stride + (width - 1) * 4, -4, width), inset((height - 1) * stride + 306 * 4, -stride, height),
  ];
  console.log(`Sheet ${page.Number} ${color}, L/T/R/B (pt) ${margins}`);
  assert.ok(margins.every((v, i) => Math.abs(v - expected[i]) <= 1), `expected margins ${expected}`);
}

if (mode === 'prepare') prepare();
else if (mode === 'verify') {
  const printed = open('printed.pdf');
  assert.equal(printed.Pages.length, 4);
  for (const [i, color] of ['red', 'blue', 'red', 'blue'].entries())
    checkSheet(printed.Pages[i], color, [36, 54, 72, 90]);
} else throw new Error('Expected prepare or verify');
