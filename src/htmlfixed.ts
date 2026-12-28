import { runOperation, type OperationContext, type OperationSteps } from './operation.js';
import type { Document } from './document.js';
import type { Page } from './page.js';
import { Matrix, mul, translate } from './text.js';
import { glyphDisplacement, glyphOrigin } from './font.js';
import { PdfDict, PdfStream } from './types.js';
import { Rgb } from './colorspace.js';
import { interpret, baseMatrix, RenderSink, Path, StrokeStyle, TextRunInfo, OffscreenUse } from './pagerender.js';
import type { LinkResolver } from './docmodel.js';
import { bounds, boxCorners } from './tableorient.js';
import { SvgSink, fmt, type SvgAssets } from './svgrender.js';
import { renderPageBackdropToPng } from './raster.js';
import { pageFormControls, formEnvelope } from './htmlforms.js';
import { escapeHtml, HtmlOptions } from './html.js';
import { FontRegistry, resolveFont } from './htmlfont.js';
import { EmbeddedFontRegistry } from './htmlfontembed.js';
import { BlendMode } from './blend.js';
import { rethrowLimit } from './errors.js';

/** One interpret pass supplies SVG graphics and positioned HTML spans.
 *  Vertical runs emit a span per mapped glyph. A successful raster pass
 *  replaces the SVG, retaining these spans for display or selection. */
class HtmlSink implements RenderSink {
  private spans: string[] = [];
  constructor(private svg: SvgSink, private fonts: FontRegistry, private embed?: EmbeddedFontRegistry) {
  }

  save(): void { this.svg.save(); }
  restore(): void { this.svg.restore(); }
  addClip(path: Path, ctm: Matrix, evenOdd: boolean): void { this.svg.addClip(path, ctm, evenOdd); }
  fill(path: Path, ctm: Matrix, color: Rgb, evenOdd: boolean): void { this.svg.fill(path, ctm, color, evenOdd); }
  stroke(path: Path, ctm: Matrix, color: Rgb, style: StrokeStyle): void { this.svg.stroke(path, ctm, color, style); }
  image(stream: PdfStream, ctm: Matrix, fillColor: Rgb): void { this.svg.image(stream, ctm, fillColor); }
  // The union and the third parameter both arrive from RenderSink; this was
  // left at the narrow `PdfDict` from 4gtd.4 until 4gtd.3, since TypeScript
  // enforces neither on an implementor.
  shading(shading: PdfDict | PdfStream, ctm: Matrix, pattern: boolean): void {
    this.svg.shading(shading, ctm, pattern);
  }
  setAlpha(fill: number, stroke: number): void { this.svg.setAlpha(fill, stroke); }
  setBlend(mode: BlendMode): void { this.svg.setBlend(mode); }
  beginOffscreen(
    region?: { x0: number; y0: number; x1: number; y1: number },
    opts?: { backdrop?: boolean; knockout?: boolean },
  ): void { this.svg.beginOffscreen(region, opts); }
  endOffscreen(use: OffscreenUse): void { this.svg.endOffscreen(use); }
  beginKnockoutElement(): void { this.svg.beginKnockoutElement(); }
  endKnockoutElement(): void { this.svg.endKnockoutElement(); }
  clearSoftMask(): void { this.svg.clearSoftMask(); }
  clipToStroke(path: Path, ctm: Matrix, style: StrokeStyle): void { this.svg.clipToStroke(path, ctm, style); }
  clipToGlyphs(infos: readonly TextRunInfo[]): boolean { return this.svg.clipToGlyphs(infos); }

  /**
   * **Text rendering mode degrades here, deliberately.** A non-painting mode (3
   * and 7) never arrives — `showText` gates it above every sink, which is what
   * makes an OCR layer invisible in this backend too — but a STROKING mode (1
   * and 5) paints filled, where raster.ts and svgrender.ts stroke for real.
   * CSS has no portable glyph stroke: `-webkit-text-stroke` is unprefixed
   * nowhere and would need the run's colour class re-keyed on the stroke paint.
   * Visible ink beats a vanished run, the rule `paintGlyphRun` already states
   * for a sink that cannot build a glyph clip. Recorded in README's limitations.
   */
  glyphRun(info: TextRunInfo): void {
    if (info.bytes.length === 0) return;
    // L: text space -> device space (ctm already folds in baseMatrix).
    const L = mul(mul(translate(0, info.rise), info.tm), info.ctm);
    // Embed mode diverts embeddable runs to their @font-face class + per-glyph
    // rendering string; a non-embeddable font returns null and falls back to map.
    // Embedding still renders glyphs with no /ToUnicode (via PUA), so the empty
    // check is on the resolved content, not the decoded text.
    const emb = this.embed?.run(info);
    let cls: string, ascent: number, content: string;
    if (emb) {
      cls = emb.cls; content = emb.chars.join('');
      ascent = resolveFont(info.fontFamily, info.bold, info.italic).ascent;
    } else {
      const r = this.fonts.get(info.fontFamily, info.bold, info.italic, info.color);
      cls = r.cls; ascent = r.ascent; content = info.decoded.text;
    }
    if (content.length === 0) return;

    // A vertical run cannot be one span: CSS would lay its glyphs across the
    // page, which is what made a vertical Japanese page export as a stack of
    // short horizontal blobs. Each glyph is placed itself, from the same
    // glyphOrigin/glyphDisplacement rules svgrender.ts and raster.ts use — a
    // third copy of the vertical arithmetic is how the backends come to
    // disagree about one page.
    if (info.font.wmode === 1) {
      this.verticalRun(info, L, cls, ascent, emb?.chars);
      return;
    }
    // The interpreter advances the next origin using Tz, Tc and Tw.
    // This span leaves spacing and scaling within the run to CSS (wqde).
    const [a, b, c, d, e, f] = L;
    const size = info.fontSize;
    // Fast path: axis-aligned, upright, uniform scale — plain left/top/font-size.
    const upright = Math.abs(b) < 1e-6 && Math.abs(c) < 1e-6 && a > 0 && d < 0
      && Math.abs(Math.abs(a) - Math.abs(d)) < 1e-6;
    let style: string;
    if (upright) {
      const dev = size * Math.abs(d);
      style = `left:${fmt(e)}px;top:${fmt(f - ascent * dev)}px;font-size:${fmt(dev)}px`;
    } else {
      // General path: same PDF-y-up -> CSS-y-down flip SvgSink uses (-c,-d);
      // the inner translateY applies the baseline->top shift in local space so
      // it rotates with the text.
      const m = `matrix(${[a, b, -c, -d, 0, 0].map(fmt).join(',')}) translateY(${fmt(-ascent * size)}px)`;
      style = `left:${fmt(e)}px;top:${fmt(f)}px;font-size:${fmt(size)}px;transform:${m}`;
    }
    this.spans.push(`<span class="${cls}" style="${style}">${escapeHtml(content)}</span>`);
  }

  /** One positioned span per glyph, for a `/WMode 1` run.
   *
   *  `chars` is the embedder's per-glyph rendering characters when embedding,
   *  and undefined in map mode. The two modes differ on ONE point, deliberately:
   *  map mode skips a glyph with no `text`, because there is nothing to show,
   *  while embed mode does not — its character is a codepoint assigned per gid,
   *  which is exactly how embedding renders a glyph that carries no
   *  `/ToUnicode`.
   *
   *  Note the offsets arrive in TEXT space and a span is positioned in device
   *  px, so each origin goes through `L`. `svgrender.ts` needs no such step: its
   *  `<tspan>` offsets are local to an element that already carries the
   *  transform. */
  private verticalRun(
    info: TextRunInfo, L: Matrix, cls: string, ascent: number, chars?: string[],
  ): void {
    const [a, b, c, d, e, f] = L;
    const size = info.fontSize;
    const upright = Math.abs(b) < 1e-6 && Math.abs(c) < 1e-6 && a > 0 && d < 0
      && Math.abs(Math.abs(a) - Math.abs(d)) < 1e-6;
    const dev = size * Math.abs(d);
    let penX = 0, penY = 0, i = 0;
    for (const g of info.font.decodeGlyphs(info.bytes)) {
      const text = chars ? chars[i] : g.text;
      if (text) {
        const [ox, oy] = glyphOrigin(g, penX, penY, size, info.hscale);
        // Text space -> device space, the same map the run-level e/f came from.
        const gx = a * ox + c * oy + e;
        const gy = b * ox + d * oy + f;
        const style = upright
          ? `left:${fmt(gx)}px;top:${fmt(gy - ascent * dev)}px;font-size:${fmt(dev)}px`
          : `left:${fmt(gx)}px;top:${fmt(gy)}px;font-size:${fmt(size)}px;transform:`
            + `matrix(${[a, b, -c, -d, 0, 0].map(fmt).join(',')}) `
            + `translateY(${fmt(-ascent * size)}px)`;
        this.spans.push(`<span class="${cls}" style="${style}">${escapeHtml(text)}</span>`);
      }
      const [dx, dy] = glyphDisplacement(g, size, info.charSp, info.wordSp, info.hscale);
      penX += dx; penY += dy;
      i++;
    }
  }

  /** The vector backdrop alone. A raster mode drops this and keeps the spans. */
  svgLayer(width: number, height: number): string {
    return this.svg.finish(width, height);
  }

  /** The positioned spans alone — emitted in every mode, since the text layer
   *  is what makes a fixed-mode page selectable whatever is behind it. */
  spanLayer(): string {
    return this.spans.join('');
  }
}

/** Positioned anchors share the page transform with the SVG and text layers. */
function pageLinks(page: Page, matrix: Matrix, resolve: LinkResolver): string {
  const links: string[] = [];
  for (const annotation of page.Annotations) {
    if (annotation.Subtype !== 'Link' || !annotation.Rect) continue;
    const href = resolve(annotation.Dict);
    if (!href) continue;
    const [x, y, right, bottom] = bounds(boxCorners(annotation.Rect, matrix));
    const style = `position:absolute;left:${fmt(x)}px;top:${fmt(y)}px;width:${fmt(right - x)}px;height:${fmt(bottom - y)}px`;
    links.push(`<a href="${escapeHtml(href)}" aria-label="${escapeHtml(annotation.Contents || href)}" style="${style}"></a>`);
  }
  return links.join('');
}

/** Build the page containers and shared font CSS. Recoverable errors in
 *  the vector walk preserve emitted content. Resource limits propagate. */
export function fixedBody(doc: Document, pages: Page[], opts: HtmlOptions): { body: string; css: string } {
  return runOperation('fixedBody', undefined, (context) => fixedBodySteps(doc, pages, opts, context));
}

/** @internal Shared resumable algorithm; delegate within the parent context. */
export function* fixedBodySteps(doc: Document, pages: Page[], opts: HtmlOptions, context: OperationContext, assets?: SvgAssets, resolveLink?: LinkResolver): OperationSteps<{ body: string; css: string }> {
  const box = opts.box ?? 'crop';
  const fonts = new FontRegistry();
  const embed = opts.fonts && opts.fonts !== 'map'
    ? new EmbeddedFontRegistry(doc, opts.fonts === 'embed-all')
    : undefined;
  const divs: string[] = [];
  // Tab order runs across the DOCUMENT, so the counter is shared by every page:
  // per-page indices would restart and interleave a multi-page form's order.
  let tabIndex = 0;
  const nextTabIndex = () => ++tabIndex;
  let anySubmit = false;
  let completed = 0;
  for (const page of pages) {
    const { matrix, width, height } = baseMatrix(page, box);
    // Before the interpret pass, which needs the suppression set it produces.
    const fc = opts.forms
      ? pageFormControls(doc, page, doc.Form, nextTabIndex)
      : undefined;
    if (fc?.submits) anySubmit = true;
    const kind = opts.backdrop ?? 'vector';
    let backdrop = '';
    if (kind !== 'vector') {
      // No `background`: renderPageToPng already defaults it to 'white', which
      // is what both modes want — .pg paints #fff behind the image, so an RGBA
      // PNG would carry an alpha channel for an invisible difference.
      const img = { scale: opts.backdropScale ?? 2, box, annotations: opts.annotations };
      try {
        // Both kinds through one entry, so the suppression set reaches a
        // rendered page too — which is what lets forms work with 'page'.
        const png = renderPageBackdropToPng(doc, page, img,
          { skipGlyphs: kind === 'raster', hideWidgets: fc?.converted });
        const href = assets ? assets.write(png, 'png') : `data:image/png;base64,${Buffer.from(png).toString('base64')}`;
        backdrop = `<img src="${href}">`;
      } catch (caught) { rethrowLimit(caught);
        // **Invariant:** a page that will not rasterize falls back to 'vector',
        // both raster modes, one rule. docxexport.ts degrades by dropping the
        // backdrop and keeping the text, which is right there and wrong here:
        // in 'page' mode the text is transparent, so dropping the backdrop
        // leaves a BLANK page. Falling back restores the backdrop and the
        // visible text together through the vector pass below.
      }
    }
    // Keyed on `backdrop`, not on `kind`: a degraded 'page' must not carry the
    // transparent-text class, or the fallback produces the blank page it exists
    // to prevent.
    const svg = new SvgSink(doc, backdrop ? undefined : assets, [0, 0, width, height], assets ? `p${page.Number}-` : '');
    const sink = new HtmlSink(svg, fonts, embed);
    try {
      interpret(doc, page, matrix, sink, { annotations: opts.annotations, hideWidgets: fc?.converted });
    } catch (caught) { rethrowLimit(caught); /* retain any layers already drawn */ }
    const anchor = assets ? ` id="page-${page.Number}"` : '';
    const links = resolveLink && opts.annotations !== false ? pageLinks(page, matrix, resolveLink) : '';
    const sel = backdrop && kind === 'page' ? ' sel' : '';
    divs.push(`<div class="pg${sel}"${anchor} style="width:${fmt(width)}px;height:${fmt(height)}px">`
      + (backdrop || sink.svgLayer(width, height)) + sink.spanLayer() + links
      // Controls last, so they stack above the backdrop and the text and can
      // actually be clicked.
      + (fc?.html ?? '') + `</div>`);
    yield context.progress('render', ++completed, pages.length, page.Number);
  }
  let body = divs.join('\n');
  if (opts.forms && anySubmit) {
    const env = formEnvelope(doc, doc.Form);
    if (env)
      body = `<form action="${escapeHtml(env.action)}" method="${env.method}">\n`
        + `${body}\n</form>`;
  }
  return { body, css: fonts.css() + (embed?.css(assets?.write) ?? '') };
}
