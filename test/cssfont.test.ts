import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Document } from '../src/document.js';
import { documentFamilyResolver, stylesheetFontResolver } from '../src/cssfont.js';
import type { CssFontFace } from '../src/cssfontface.js';
import { INITIAL_STYLE, type ComputedStyle } from '../src/cssprop.js';
import { EmbeddedFont } from '../src/embeddedfont.js';
import { ResourceLimitError } from '../src/errors.js';
import type { AuthoringFont } from '../src/stamp.js';
import { buildNamedFont } from './helpers/build-sfnt.js';

function folderWith(files: Record<string, Uint8Array>): string {
  const dir = mkdtempSync(join(tmpdir(), 'pdf4ts-cssfont-'));
  for (const [rel, bytes] of Object.entries(files)) writeFileSync(join(dir, rel), bytes);
  return dir;
}

describe('the generic families', () => {
  it('maps serif to Times, sans-serif to Helvetica, monospace to Courier', () => {
    const r = documentFamilyResolver(Document.New());
    expect(r(['serif']).regular).toBe('Times-Roman');
    expect(r(['sans-serif']).regular).toBe('Helvetica');
    expect(r(['monospace']).regular).toBe('Courier');
  });

  it('fills all four faces of the generic family', () => {
    // Emphasis is relative to the FAMILY, so a generic must resolve to four
    // faces rather than to one face repeated.
    const r = documentFamilyResolver(Document.New());
    expect(r(['serif'])).toEqual({
      regular: 'Times-Roman', bold: 'Times-Bold',
      italic: 'Times-Italic', boldItalic: 'Times-BoldItalic',
    });
  });

  it('is case-insensitive, as CSS keywords are', () => {
    const r = documentFamilyResolver(Document.New());
    expect(r(['Monospace']).regular).toBe('Courier');
  });

  it('accepts the ui- and system-ui aliases', () => {
    const r = documentFamilyResolver(Document.New());
    expect(r(['ui-serif']).regular).toBe('Times-Roman');
    expect(r(['ui-monospace']).regular).toBe('Courier');
    expect(r(['system-ui']).regular).toBe('Helvetica');
  });

  it('takes the FIRST generic in the list', () => {
    const r = documentFamilyResolver(Document.New());
    expect(r(['monospace', 'serif']).regular).toBe('Courier');
  });
});

describe('the fallback rule', () => {
  it('falls back to sans-serif for a named family that resolves to nothing', () => {
    // font-family: Garamond alone admits no principled answer; a name-to-class
    // table can never be complete, so the rule is stated rather than guessed.
    const r = documentFamilyResolver(Document.New());
    expect(r(['Garamond']).regular).toBe('Helvetica');
  });

  it("uses the list's own generic rather than the default when there is one", () => {
    // The distinguishing case: the default is Helvetica, so a list ending in
    // `serif` must give Times or the fallback is swallowing the generic.
    const r = documentFamilyResolver(Document.New());
    expect(r(['Garamond', 'serif']).regular).toBe('Times-Roman');
  });

  it('falls back for an empty list', () => {
    expect(documentFamilyResolver(Document.New())([]).regular).toBe('Helvetica');
  });
});

describe('registered families', () => {
  it('prefers a registered family over the generic', () => {
    const dir = folderWith({ 'a.ttf': buildNamedFont({ family: 'Alpha Sans' }) });
    const doc = Document.New();
    doc.RegisterFontFolder(dir);
    const fam = documentFamilyResolver(doc)(['Alpha Sans', 'serif']);
    // An EmbeddedFont, not the string 'Times-Roman'.
    expect(typeof fam.regular).not.toBe('string');
  });

  it('walks the family CHAIN, taking the first that resolves', () => {
    const dir = folderWith({ 'a.ttf': buildNamedFont({ family: 'Alpha Sans' }) });
    const doc = Document.New();
    doc.RegisterFontFolder(dir);
    const fam = documentFamilyResolver(doc)(['Missing Face', 'Alpha Sans', 'serif']);
    expect(typeof fam.regular).not.toBe('string');
  });

  it('fills an unstated slot from regular rather than leaving it undefined', () => {
    // LoadFontFamily leaves a slot undefined when no face plays that role;
    // mdstyle.resolveFamily is the ONE owner of the fill rule, so a one-face
    // family still comes back with four faces.
    const dir = folderWith({ 'a.ttf': buildNamedFont({ family: 'Solo Sans' }) });
    const doc = Document.New();
    doc.RegisterFontFolder(dir);
    const fam = documentFamilyResolver(doc)(['Solo Sans']);
    expect(fam.bold).toBe(fam.regular);
    expect(fam.boldItalic).toBe(fam.regular);
  });

  it('falls through to the generic when no named family resolves', () => {
    const doc = Document.New();
    doc.RegisterFontFolder(folderWith({ 'a.ttf': buildNamedFont({ family: 'Alpha Sans' }) }));
    expect(documentFamilyResolver(doc)(['Beta Serif', 'monospace']).regular).toBe('Courier');
  });
});

describe('memoization', () => {
  it('returns the SAME resolved family for a repeated list', () => {
    // buildBoxes asks once per element, so a document of 500 paragraphs asks
    // 500 times for the same list.
    const r = documentFamilyResolver(Document.New());
    expect(r(['serif'])).toBe(r(['serif']));
  });

  it('does not confuse two different lists', () => {
    const r = documentFamilyResolver(Document.New());
    expect(r(['serif']).regular).toBe('Times-Roman');
    expect(r(['monospace']).regular).toBe('Courier');
    expect(r(['serif']).regular).toBe('Times-Roman');
  });

  it('does not confuse a two-family chain with one two-word family', () => {
    // The reason the key joins on NUL rather than a space: under a space
    // ['Alpha', 'Sans'] and ['Alpha Sans'] key IDENTICALLY, and they are
    // different requests.
    const dir = folderWith({ 'a.ttf': buildNamedFont({ family: 'Alpha Sans' }) });
    const doc = Document.New();
    doc.RegisterFontFolder(dir);
    const r = documentFamilyResolver(doc);
    // 'Alpha Sans' is installed; neither 'Alpha' nor 'Sans' is, so the chain
    // falls through to the default while the single family resolves.
    expect(typeof r(['Alpha Sans']).regular).not.toBe('string');
    expect(r(['Alpha', 'Sans']).regular).toBe('Helvetica');
  });

  it('hands one document the same resolver twice', () => {
    // Repeated AddHtml on one document must share a warm memo.
    const doc = Document.New();
    expect(documentFamilyResolver(doc)).toBe(documentFamilyResolver(doc));
  });

  it('gives two documents different resolvers', () => {
    // A resolver closes over its document's registered folders, so sharing one
    // across documents would leak one document's fonts into another.
    expect(documentFamilyResolver(Document.New()))
      .not.toBe(documentFamilyResolver(Document.New()));
  });
});

const cssStyle = (fontFamily: string[], fontWeight = 400, fontStyle: ComputedStyle['fontStyle'] = 'normal') =>
  ({ ...INITIAL_STYLE, fontFamily, fontWeight, fontStyle });

const cssFace = (value: string, weight = 400, style: CssFontFace['style'] = 'normal', family = 'Heading'): CssFontFace =>
  ({ family, weight, style, sources: [{ kind: 'url', value }] });

function programName(font: AuthoringFont | undefined): string | undefined {
  return font instanceof EmbeddedFont ? font.sfnt.postScriptName : undefined;
}

describe('stylesheet faces', () => {
  it('uses the declared numeric weight within the matching slant', () => {
    const resolve = stylesheetFontResolver(Document.New(), [
      cssFace('Upright', 450), cssFace('Italics', 450, 'italic'),
      cssFace('LightOblique', 410, 'oblique'), cssFace('HeavyOblique', 490, 'oblique'),
    ], (src) => buildNamedFont({ family: src }));

    expect(programName(resolve(cssStyle(['hEaDiNg'], 450, 'oblique')))).toBe('HeavyOblique');
    expect(programName(resolve(cssStyle(['Heading'], 450, 'italic')))).toBe('Italics');
  });

  it('tries later tied faces first, their sources in order, and caches unavailable URLs', () => {
    const urls: string[] = [];
    const doc = Document.New();
    const resolve = stylesheetFontResolver(doc, [
      cssFace('Earlier'), { ...cssFace('Unused'), sources: [
        { kind: 'url', value: 'absent' }, { kind: 'url', value: 'invalid' },
      ] }, cssFace('absent', 700), cssFace('Earlier', 500, 'italic', 'Other'),
    ], (src) => {
      urls.push(src);
      if (src === 'invalid') return Uint8Array.of(1, 2, 3);
      if (src === 'Earlier') return buildNamedFont({ family: src });
      return undefined;
    });

    const first = resolve(cssStyle(['Heading']));
    expect(programName(first)).toBe('Earlier');
    expect(resolve(cssStyle(['Heading'], 700))).toBe(first);
    expect(resolve(cssStyle(['Other'], 500, 'italic'))).toBe(first);
    expect(urls).toEqual(['absent', 'invalid', 'Earlier']);
  });

  it('gives an earlier registered or generic family priority over a later stylesheet family', () => {
    const doc = Document.New();
    doc.RegisterFontFolder(folderWith({ 'regular.ttf': buildNamedFont({ family: 'Registered' }) }));
    const urls: string[] = [];
    const resolve = stylesheetFontResolver(doc, [cssFace('Web'), cssFace('missing', 400, 'normal', 'Registered')], (src) => {
      urls.push(src);
      return src === 'Web' ? buildNamedFont({ family: 'Web' }) : undefined;
    });

    expect(resolve(cssStyle(['serif', 'Registered', 'Heading'], 700, 'italic'))).toBeUndefined();
    expect(resolve(cssStyle(['Registered', 'Heading']))).toBeUndefined();
    expect(resolve(cssStyle(['serif', 'Unused']))).toBeUndefined();
    expect(urls).toEqual(['missing']);
  });

  it('resolves local names by registered PostScript identity', () => {
    const doc = Document.New();
    doc.RegisterFontFolder(folderWith({ 'bold.ttf': buildNamedFont({ family: 'Registered', postScriptName: 'Registered-Bold' }) }));
    const localFace = (name: string, family: string): CssFontFace => ({
      ...cssFace('unused', 400, 'normal', family), sources: [{ kind: 'local', value: name }],
    });
    const resolve = stylesheetFontResolver(doc, [localFace('Registered-Bold', 'Heading'), localFace('Registered', 'Other')]);

    expect(programName(resolve(cssStyle(['Heading'])))).toBe('Registered-Bold');
    expect(resolve(cssStyle(['Other']))).toBeUndefined();
  });

  it('delegates an unavailable face to the existing family fallback', () => {
    const doc = Document.New();
    doc.RegisterFontFolder(folderWith({ 'regular.ttf': buildNamedFont({ family: 'Registered' }) }));
    const families = ['Missing', 'serif', 'Registered'];
    const selected = stylesheetFontResolver(doc, [cssFace('missing.ttf', 400, 'normal', 'Missing')]);
    expect(selected(cssStyle(families))).toBeUndefined();
    expect(programName(documentFamilyResolver(doc)(families).regular)).toBe('Registered');
  });

  it.each(['base64', 'escaped base64', 'percent'] as const)('loads %s-encoded data without consulting the callback', (encoding) => {
    const font = buildNamedFont({ family: 'Embedded' });
    const escapeBytes = (bytes: Uint8Array) =>
      Array.from(bytes, b => `%${b.toString(16).padStart(2, '0')}`).join('');
    const base64 = Buffer.from(font).toString('base64');
    const src = encoding === 'percent' ? `data:font/ttf,${escapeBytes(font)}`
      : `DATA:font/ttf;base64,${encoding === 'base64' ? base64 : escapeBytes(Buffer.from(base64))}  `;
    const doc = Document.New();
    doc.loadLimits = doc.loadLimits.with({ maxFileBytes: font.length });
    const resolve = stylesheetFontResolver(doc, [cssFace(src)], () => {
      throw new Error('data URLs must resolve internally');
    });

    expect(programName(resolve(cssStyle(['Heading'])))).toBe('Embedded');
  });

  it.each(['data', 'callback'] as const)('rejects a %s font that exceeds the input byte limit', (source) => {
    const doc = Document.New();
    doc.loadLimits = doc.loadLimits.with({ maxFileBytes: 4 });
    const font = buildNamedFont({ family: 'Oversized' });
    const url = source === 'data' ? 'data:font/ttf;base64,AAECAwQ=' : 'overflow.ttf';
    const resolve = stylesheetFontResolver(doc, [cssFace(url)], () => font);

    expect(() => resolve(cssStyle(['Heading']))).toThrow(ResourceLimitError);
  });

  it('propagates errors raised by the caller callback', () => {
    const error = new Error('asset store is unavailable');
    const resolve = stylesheetFontResolver(Document.New(), [cssFace('offline.ttf')], () => { throw error; });

    expect(() => resolve(cssStyle(['Heading']))).toThrow(error);
  });
});
