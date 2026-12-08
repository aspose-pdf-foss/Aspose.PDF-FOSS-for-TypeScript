import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Document } from '../src/document.js';
import { htmlFileToPdf } from '../src/node.js';
import { PageFormat } from '../src/pageformat.js';
import { buildNamedFont, stripTable } from './helpers/build-sfnt.js';

const font = (name: string): Uint8Array => buildNamedFont({ family: name });
const dataFont = (name: string): string => 'data:font/ttf;base64,' + Buffer.from(font(name)).toString('base64');
const family = (name?: string): string | undefined => name?.replace(/^[A-Z]{6}\+/, '');

describe('HTML stylesheet @font-face', () => {
  it('embeds the selected weight and slant and paints the glyph after reopening', () => {
    const doc = Document.New();
    const sources = new Map([
      ['probe-medium.ttf', font('ProbeMedium')],
      ['probe-italic.ttf', font('ProbeItalic')],
      ['probe-oblique.ttf', font('ProbeOblique')],
    ]);
    doc.AddHtml(`
      <style>
        @font-face { font-family: "Probe Face"; src: url("${dataFont('ProbeRegular')}") }
        @media screen {
          @font-face { font-family: "Probe Face"; src: url("${dataFont('ScreenOnly')}") }
        }
        @media print {
          @font-face { font-family: "Probe Face"; font-weight: 450; src: url(probe-medium.ttf) }
          @font-face { font-family: "Probe Face"; font-weight: 450; font-style: italic; src: url(probe-italic.ttf) }
          @font-face { font-family: "Probe Face"; font-weight: 450; font-style: oblique; src: url(probe-oblique.ttf) }
        }
        p { font-family: "probe face", sans-serif; font-size: 40px }
      </style>
      <p>A</p>
      <p style="font-weight:450">A</p>
      <p style="font-weight:450;font-style:italic">A</p>
      <p style="font-weight:450;font-style:oblique">A</p>
    `, { resolveFont: (src: string) => sources.get(src) });

    const reopened = Document.Open(doc.Save());
    const page = reopened.Pages[0];
    const glyphs = page.GetTextFragments();
    expect(glyphs.map(({ text, fontName }) => [text, family(fontName)])).toEqual([
      ['A', 'ProbeRegular'], ['A', 'ProbeMedium'], ['A', 'ProbeItalic'], ['A', 'ProbeOblique'],
    ]);
    expect(reopened.Fonts.filter((entry) => entry.embedded)).toHaveLength(4);
    for (const { quad } of glyphs) {
      // The synthetic box has a one-em advance. The CSS size is 30pt.
      expect(quad[2] - quad[0]).toBeCloseTo(30, 3);
    }

    // The box glyph fills x=.1-.9em and y=0-.7em relative to its baseline.
    const { data, height, stride } = page.ToPixels();
    const { quad: [x, baseline], fontSize } = glyphs[0];
    const row = Math.floor(height - (baseline + 0.5 * fontSize));
    const red = (em: number) => data[row * stride + Math.floor(x + em * fontSize) * 4];
    expect([red(0), red(0.2), red(0.5), red(0.8), red(0.98)]).toEqual([255, 0, 0, 0, 255]);
  });

  it('tries source URLs in order and measures the first usable font', () => {
    const doc = Document.New();
    const { page } = doc.AddPage(PageFormat.A4);
    const seen: string[] = [];
    page.AddHtml(`
      <style>
        @font-face {
          font-family: Ordered;
          src: url("data:font/ttf;base64,???"), url(missing.ttf), url(damaged.ttf), url(unmapped.ttf),
            url("assets/(faces)/one, two.ttf") format("truetype"), url(unused.ttf);
        }
      </style>
      <p style="font-family:Ordered;font-size:40px">A<span style="font-family:monospace">x</span></p>
    `, [40, 40, 400, 600], {
      resolveFont: (src: string) => {
        seen.push(src);
        if (src === 'missing.ttf') return undefined;
        if (src === 'damaged.ttf') return Uint8Array.of(1, 2, 3);
        if (src === 'unmapped.ttf') return stripTable(font('UnmappedBox'), 'cmap');
        return font('OrderedBox');
      },
    });

    expect(seen).toEqual(['missing.ttf', 'damaged.ttf', 'unmapped.ttf', 'assets/(faces)/one, two.ttf']);
    const [box, marker] = Document.Open(doc.Save()).Pages[0].GetTextFragments();
    expect(family(box.fontName)).toBe('OrderedBox');
    expect(marker.text).toBe('x');
    // The following, independently measured run starts one em to the right.
    expect(marker.quad[0] - box.quad[0]).toBeCloseTo(30, 3);
  });

  it('continues down the family list when a face has no usable source', () => {
    const doc = Document.New();
    const flow = doc.NewFlow();
    flow.AddHtml(`
      <style>
        @font-face { font-family: Missing; src: url(missing.ttf) }
        @font-face { font-family: Available; src: url("${dataFont('AvailableBox')}") }
      </style>
      <p style="font-family:Missing, Available, monospace">A</p>
      <p style="font-family:Missing, monospace">x</p>
    `);
    flow.Render();

    expect(Document.Open(doc.Save()).Pages[0].GetTextFragments().map(({ fontName }) => family(fontName)))
      .toEqual(['AvailableBox', 'Courier']);
  });

  it('keeps declarations and URL results scoped to each import on the same document', () => {
    const doc = Document.New();
    const html = '<style>@font-face{font-family:Scoped;src:url(same.ttf)}</style>'
      + '<p style="font-family:Scoped,monospace">A</p>';
    doc.AddHtml(html, { resolveFont: () => font('FirstImport') });
    doc.AddHtml(html, { resolveFont: () => font('SecondImport') });
    doc.AddHtml('<p style="font-family:Scoped,monospace">A</p>');

    expect(Document.Open(doc.Save()).Pages.map((page) => family(page.GetTextFragments()[0].fontName)))
      .toEqual(['FirstImport', 'SecondImport', 'Courier']);
  });

  it('retains the font supplied by a resolver that reuses its byte buffer', () => {
    const doc = Document.New();
    const bytes = font('Reusable');
    const html = '<style>@font-face{font-family:Reusable;src:url(buffer.ttf)}</style>'
      + '<p style="font-family:Reusable">A</p>';
    doc.AddHtml(html, { resolveFont: () => bytes });
    bytes.fill(0);
    const reopened = Document.Open(doc.Save());
    expect(family(reopened.Pages[0].GetTextFragments()[0].fontName)).toBe('Reusable');
    expect(reopened.Pages[0].GetText()).toBe('A');
    expect(reopened.Pages[0].ToPixels().data.some((value, i) => i % 4 === 0 && value < 128)).toBe(true);
  });

  it('lets an explicit family resolver override the declared face', () => {
    const doc = Document.New();
    const seen: string[] = [];
    doc.AddHtml('<style>@font-face{font-family:Override;src:url(override.ttf)}</style>'
      + '<p style="font-family:Override">A</p>', {
      resolveFamily: () => ({
        regular: 'Courier', bold: 'Courier-Bold', italic: 'Courier-Oblique', boldItalic: 'Courier-BoldOblique',
      }),
      resolveFont: (src: string) => { seen.push(src); return font('StylesheetFace'); },
    });
    expect(seen).toEqual([]);
    expect(Document.Open(doc.Save()).Pages[0].GetTextFragments()[0].fontName).toBe('Courier');
  });

  it('preserves the error thrown by the font resolver', () => {
    const doc = Document.New();
    const failure = new Error('font store failure');
    let caught: unknown;
    try {
      doc.AddHtml('<style>@font-face{font-family:Failure;src:url(failure.ttf)}</style>'
        + '<p style="font-family:Failure">A</p>', { resolveFont: () => { throw failure; } });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBe(failure);
  });

  it('uses the resolver for a file import and leaves sibling font access to the caller', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'html-font-face-'));
    try {
      const input = join(dir, 'source.html');
      const fallback = join(dir, 'fallback.pdf');
      const resolved = join(dir, 'resolved.pdf');
      const bytes = font('SiblingFace');
      await writeFile(join(dir, 'sibling.ttf'), bytes);
      await writeFile(input, '<style>@font-face{font-family:Sibling;src:url(sibling.ttf)}</style>'
        + '<p style="font-family:Sibling,monospace">A</p>');

      await htmlFileToPdf(input, fallback);
      await htmlFileToPdf(input, resolved, {
        resolveFont: (src: string) => src === 'sibling.ttf' ? bytes : undefined,
      });

      const selected = async (path: string) =>
        family(Document.Open(await readFile(path)).Pages[0].GetTextFragments()[0].fontName);
      expect(await selected(fallback)).toBe('Courier');
      expect(await selected(resolved)).toBe('SiblingFace');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
