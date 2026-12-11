import { describe, it, expect } from 'vitest';
import { Document } from '../src/document.js';
import { PageFormat } from '../src/pageformat.js';
import { decodePng } from './helpers/decode-png.js';

const print = { format: PageFormat.custom(300, 400), marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0 };

// v9j3.4: a box holding several children paints one slice per child, and its
// gradient is laid out over the WHOLE box — `BoxRun.natural` gives the box's
// height, gaps between the children included, and `BoxRun.used` how far down
// the box each slice starts, the gap the previous slice painted over
// included. Either one wrong and the ramp is no longer one line from the
// box's top to its bottom: it restarts, or reaches its end colour early.
describe('a multi-child box ramps its gradient once, top to bottom', () => {
  it('t = blue / (red + blue) grows linearly down the whole box, across the gaps', () => {
    const d = Document.New();
    d.AddHtml(
      '<div style="background:linear-gradient(#f00,#00f);font-family:Helvetica">'
      + '<p style="margin:32px 0 30px">a</p><p style="margin:30px 0">b</p><p style="margin:30px 0">c</p></div>',
      print,
    );
    const png = decodePng(d.Pages[0].ToImage({ scale: 1 }));
    const ch = png.data.length / (png.width * png.height);
    const x = png.width - 20;                                  // clear of the one-letter text
    const at = (y: number): [number, number, number] => {
      const i = (y * png.width + x) * ch;
      return [png.data[i], png.data[i + 1], png.data[i + 2]];
    };
    const painted = (y: number): boolean => { const [r, g, b] = at(y); return !(r > 245 && g > 245 && b > 245); };
    let top = 0; while (top < png.height && !painted(top)) top++;
    let bottom = top; while (bottom < png.height && painted(bottom)) bottom++;
    // The 32px leading margin puts the sample on the same pixel phase.
    expect(top).toBe(24);
    expect(bottom - top).toBeGreaterThan(60);
    let worst = 0;
    for (let y = top + 2; y < bottom - 2; y += 3) {
      const [r, , b] = at(y);
      const t = b / (r + b), want = (y + 0.5 - top) / (bottom - top);
      worst = Math.max(worst, Math.abs(t - want));
    }
    expect(worst).toBeLessThan(0.04);
  });

  it.each(['spacer', 'leading margin'] as const)('has no raster seam at a fractional offset from a %s', offset => {
    const doc = Document.New();
    doc.AddHtml((offset === 'spacer' ? '<div style="height:30px"></div>' : '')
      + '<div style="background:linear-gradient(#f00,#00f);font-family:Helvetica">'
      + `<p style="margin:${offset === 'spacer' ? '0' : '30px'} 0 30px">a</p>`
      + '<p style="margin:30px 0">b</p><p style="margin:30px 0">c</p></div>', print);
    expect(doc.Pages).toHaveLength(1);
    const png = decodePng(doc.Pages[0].ToImage({ scale: 1 }));
    const rows = [95, 96, 97].map(y => png.at(280, y));
    expect(rows.map(([, g]) => g)).toEqual([0, 0, 0]);
    expect(rows[0][2]).toBeLessThan(rows[1][2]);
    expect(rows[1][2]).toBeLessThan(rows[2][2]);
  });

  it('paints a translucent gradient over its base colour once across a saved seam', () => {
    const doc = Document.New();
    doc.AddHtml('<div style="height:30px"></div>'
      + '<div style="background-color:#0f0;background-image:linear-gradient(rgba(255,0,0,.5),rgba(0,0,255,.5));'
      + 'font-family:Helvetica;border-radius:20px">'
      + '<p style="margin:0 0 30px">a</p><p style="margin:30px 0">b</p><p style="margin:30px 0">c</p></div>', print);
    const saved = Document.Open(doc.Save());
    const png = decodePng(saved.Pages[0].ToImage({ scale: 1 }));
    for (const y of [95, 96, 97]) {
      const [r, g, b] = png.at(280, y);
      expect(Math.abs(g - 127.5)).toBeLessThanOrEqual(1.5);
      expect(Math.abs(r + b - 127.5)).toBeLessThanOrEqual(1.5);
    }
    expect(png.at(7, 24).slice(0, 3)).toEqual([255, 255, 255]);
  });
});
