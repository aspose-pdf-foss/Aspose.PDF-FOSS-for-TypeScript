// Usage is documented in docs/superpowers/notes/2026-12-09-rrd-filing-fidelity.md.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { LinkAnnotation } from '../src/annotation.js';
import { documentFamilyResolver } from '../src/cssfont.js';
import type { HtmlFlowOptions } from '../src/htmlflow.js';
import { Document, PageFormat } from '../src/index.js';
import { resolveFamily } from '../src/mdstyle.js';

const [source, chrome, output, ...options] = process.argv.slice(2);
if (!source || !chrome || !output)
  throw new Error('Pass the filing HTML, Chrome executable, output directory, optional --sample, --diagnose-layout, and reference PDFs');

const sourceBytes = readFileSync(source);
const filing = /<html\b[\s\S]*?<\/html>/i.exec(sourceBytes.toString('utf8'))?.[0];
if (!filing || !/<head\b[^>]*>/i.test(filing)) throw new Error('Expected the original filing HTML');
const explicitBreaks = /<p\s+style=.page-break-before:always/gi;
const breaks = [...filing.matchAll(explicitBreaks)];
const sampleSections = options.includes('--sample') ? [1, 2, 3, 7, 11, 19] : undefined;
const diagnoseLayout = options.includes('--diagnose-layout');
if (sampleSections && breaks.length < sampleSections.at(-1)!) throw new Error('Filing lacks the selected sections');
const html = sampleSections
  ? sampleSections.map(n => filing.slice(n === 1 ? 0 : breaks[n - 2].index, breaks[n - 1].index)).join('')
    + '</BODY></HTML>'
  : filing;
const references = options.filter(option => option !== '--sample' && option !== '--diagnose-layout');

const directory = resolve(output);
mkdirSync(directory, { recursive: true });
const filename = (name: string) => join(directory, name);
const format = PageFormat.custom(658, 842);
const marginX = 90;
const marginY = 72;
const printHtml = html.replace(/<head\b[^>]*>/i, head =>
  `${head}<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`);
writeFileSync(filename('filing.html'), html);
const chromePdf = filename('chrome.pdf');

interface ChromePrintSettings {
  format: PageFormat;
  marginX: number;
  marginY: number;
  bottomMargin?: number;
  measureParagraphs?: boolean;
  matchSpacerLeading?: boolean;
}

// Reproduce the built-in serif's 1.2 line height only on the filing's blank
// 8 pt serif spacers. Exclude inline font declarations and legacy font elements.
const matchSpacerLeading = String.raw`(() => {
  const serif = getComputedStyle(document.documentElement).fontFamily;
  let adjusted = 0;
  for (const p of document.querySelectorAll('p')) {
    if (p.textContent.trim() || !p.textContent.includes('\u00a0')) continue;
    const style = getComputedStyle(p);
    if (style.fontFamily !== serif || style.lineHeight !== 'normal'
      || Math.abs(parseFloat(style.fontSize) * 0.75 - 8) > 0.001) continue;
    let authored = false;
    for (let e = p; e; e = e.parentElement) {
      if (e.style.fontFamily || e.tagName === 'FONT') { authored = true; break; }
    }
    if (authored) continue;
    p.style.lineHeight = '1.2';
    adjusted++;
  }
  return adjusted;
})()`;

async function printWithChrome(markup: string, pdf: string,
  settings: ChromePrintSettings = { format, marginX, marginY }) {
  const profile = mkdtempSync(filename('chrome-profile-'));
  const browser = spawn(chrome, [
    '--headless', '--disable-gpu', '--no-first-run', '--disable-background-networking',
    '--disable-extensions', '--remote-debugging-pipe', `--user-data-dir=${profile}`,
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const exited = new Promise<void>(resolveExit => browser.once('close', () => resolveExit()));
  const incoming = browser.stdio[4] as Readable;
  const outgoing = browser.stdio[3] as Writable;
  let nextId = 0;
  let buffer = '';
  const callbacks = new Map<number, (message: { error?: { message: string }; result: unknown }) => void>();
  const rejectPending = (message: string) => {
    for (const callback of callbacks.values()) callback({ error: { message }, result: undefined });
    callbacks.clear();
  };
  browser.once('error', error => rejectPending(error.message));
  browser.once('close', code => rejectPending(`Chrome exited with status ${code}`));
  incoming.setEncoding('utf8').on('data', chunk => {
    buffer += chunk;
    for (let end = buffer.indexOf('\0'); end >= 0; end = buffer.indexOf('\0')) {
      const message = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      callbacks.get(message.id)?.(message);
      callbacks.delete(message.id);
    }
  });
  function call<T>(method: string, params = {}, sessionId?: string): Promise<T> {
    return new Promise((resolveCall, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        callbacks.delete(id);
        reject(new Error(`Chrome timed out in ${method}`));
      }, 120_000);
      callbacks.set(id, message => {
        clearTimeout(timer);
        if (message.error) reject(new Error(`${method}: ${message.error.message}`));
        else resolveCall(message.result as T);
      });
      outgoing.write(JSON.stringify({ id, method, params, sessionId }) + '\0', error => {
        if (error) {
          callbacks.delete(id);
          clearTimeout(timer);
          reject(error);
        }
      });
    });
  }
  try {
    const { product } = await call<{ product: string }>('Browser.getVersion');
    const { targetId } = await call<{ targetId: string }>('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await call<{ sessionId: string }>('Target.attachToTarget', { targetId, flatten: true });
    const { frameTree } = await call<{ frameTree: { frame: { id: string } } }>('Page.getFrameTree', {}, sessionId);
    await call('Page.setDocumentContent', { frameId: frameTree.frame.id, html: markup }, sessionId);
    let paragraphHeights: number[] | undefined;
    let adjustedSpacers: number | undefined;
    if (settings.measureParagraphs || settings.matchSpacerLeading) {
      await call('Emulation.setEmulatedMedia', { media: 'print' }, sessionId);
    }
    if (settings.matchSpacerLeading) {
      const { result } = await call<{ result: { value?: number } }>('Runtime.evaluate', {
        expression: matchSpacerLeading, returnByValue: true,
      }, sessionId);
      if (result.value === undefined) throw new Error('Chrome did not measure the blank serif spacers');
      adjustedSpacers = result.value;
    }
    if (settings.measureParagraphs) {
      const { result } = await call<{ result: { value: number[] } }>('Runtime.evaluate', {
        expression: "Array.from(document.querySelectorAll('p'), p => p.getBoundingClientRect().height * 0.75)",
        returnByValue: true,
      }, sessionId);
      paragraphHeights = result.value;
    }
    const { data } = await call<{ data: string }>('Page.printToPDF', {
      paperWidth: settings.format.width / 72, paperHeight: settings.format.height / 72,
      marginLeft: settings.marginX / 72, marginRight: settings.marginX / 72,
      marginTop: settings.marginY / 72, marginBottom: (settings.bottomMargin ?? settings.marginY) / 72,
      displayHeaderFooter: false, printBackground: true, generateTaggedPDF: false,
    }, sessionId);
    writeFileSync(pdf, Buffer.from(data, 'base64'));
    return { product, paragraphHeights, adjustedSpacers };
  } finally {
    browser.kill();
    await exited;
  }
}

const { product: chromeVersion } = await printWithChrome(printHtml, chromePdf);

const countBy = <T>(items: T[], key: (item: T) => string) => {
  const counts = new Map<string, number>();
  for (const item of items) {
    const label = key(item);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return Object.fromEntries([...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
};

const tocSections = ['QUESTIONS AND ANSWERS ABOUT THE MERGER AND THE SPECIAL MEETING', 'SUMMARY'];
const registration = 'Common stock, par value $1.25 per share';
const contentsBacklink = 'Table of Contents';
const clean = (text: string) => text.replace(/\s+/g, ' ').trim();
const round = (point: number) => Number(point.toFixed(2));

function measure(pdf: string) {
  const doc = Document.Open(readFileSync(pdf));
  const names = new Map(doc.GetNamedDestinations().map(({ name, dest }) => [name, dest]));
  const pages = doc.Pages.map((page, index) => {
    const fragments = page.GetTextFragments();
    const links = page.Annotations.filter((a): a is LinkAnnotation => a instanceof LinkAnnotation);
    const text = page.GetText();
    const starts = fragments.filter(f => clean(f.text) === contentsBacklink);
    return { page: index + 1, fragments, links, starts, text, box: page.MediaBox };
  });
  const links = pages.flatMap(page => page.links);
  const target = (link: LinkAnnotation) => {
    const dest = link.Dest;
    return dest && 'name' in dest ? names.get(dest.name) ?? dest : dest;
  };
  // Only link boxes with area are clickable. The .NET dialect also emits anchor marks.
  const clickable = (link: LinkAnnotation) => {
    const rect = link.Rect;
    return rect && rect[2] > rect[0] && rect[3] > rect[1];
  };
  const jumps = links.filter(link => {
    const dest = target(link);
    return clickable(link) && dest && 'page' in dest;
  });
  const startsByPage = pages.flatMap(page => page.starts.map(f => ({
    page: page.page, baselineFromTop: round(page.box[3] - f.quad[1]),
  })));
  const sectionStarts = pages.filter(page => page.starts.length > 0).map(page => page.page);
  const sectionPageSpans = sectionStarts.map((start, i) => (sectionStarts[i + 1] ?? pages.length + 1) - start);
  const section46 = diagnoseLayout && !sampleSections && sectionStarts.length >= 46
    ? measureSection46(sectionStarts[45], sectionStarts[46] ?? pages.length + 1) : undefined;

  function measureSection46(start: number, end: number) {
    const text = pages.slice(start - 1, end - 1).flatMap(page => page.fragments.flatMap(fragment => {
      const label = clean(fragment.text);
      return label ? [{ label, page: page.page, baselineFromTop: round(page.box[3] - fragment.quad[1]) }] : [];
    }));
    const footer = text.at(-1);
    if (footer?.label !== '36') return undefined;
    return { span: end - start, lastBody: text.at(-2), footer };
  }
  const tocPage = pages.find(page => /\bTABLE OF CONTENTS\b/.test(page.text));

  const tocLinks = tocSections.map(label => {
    // Narrow the annotation search to the line holding the entry. Chrome can
    // split a wrapped anchor over several link boxes with the same destination.
    const prefix = label.split(' ').slice(0, 3).join(' ');
    const entry = tocPage?.fragments.find(f => clean(f.text).startsWith(prefix));
    const targets = entry ? tocPage!.links.filter(link => {
      const rect = link.Rect;
      return rect && clickable(link) && rect[0] < entry.quad[2] && rect[2] > entry.quad[0]
        && rect[1] <= entry.quad[1] + 2 && rect[3] >= entry.quad[1] - 2;
    }).map(link => target(link) ?? link.Action) : [];
    const landing = targets.flatMap(dest => {
      if (!dest || !('page' in dest)) return [];
      const heading = pages[dest.page - 1]?.fragments.find(f => clean(f.text).startsWith(prefix));
      const top = dest.view?.type === 'XYZ' ? dest.view.top : undefined;
      return [{
        page: dest.page,
        headingBaseline: heading ? round(heading.quad[1]) : null,
        topAboveHeadingBaseline: heading && typeof top === 'number' ? round(top - heading.quad[1]) : null,
      }];
    });
    return { label, entryPage: entry ? tocPage!.page : null, targets, landing };
  });
  const tablePage = pages.find(page => page.fragments.some(f => clean(f.text).includes(registration)));
  const row = tablePage?.fragments.find(f => clean(f.text).includes(registration));
  const rowFragments = row ? tablePage!.fragments.filter(f =>
    Math.abs(f.quad[1] - row.quad[1]) < 0.6 && clean(f.text)) : [];
  return {
    pages: pages.length,
    mediaBox: pages[0]?.box,
    contentsBacklinks: startsByPage.length,
    pagesWithContentsBacklinks: pages.filter(page => page.starts.length > 0).length,
    contentsBacklinksWithin120ptOfTop: startsByPage.filter(f => f.baselineFromTop <= 120).length,
    firstContentsBacklinks: startsByPage.slice(0, 12),
    sectionPageSpans,
    section46,
    namedDestinations: names.size,
    clickableLinks: links.filter(clickable).length,
    clickableLocalJumps: jumps.length,
    clickableUriLinks: links.filter(link => clickable(link) && link.Action?.type === 'uri').length,
    tocPage: tocPage?.page,
    tocLinks,
    firstClickableJump: jumps[0] && target(jumps[0]),
    registrationRow: {
      page: tablePage?.page,
      fragments: rowFragments.map(f => ({ text: clean(f.text), quad: f.quad.map(round) })),
    },
  };
}

/** Use the existing HTML font callback for the filing's bare generic serif. */
function serifOptions(doc: Document): HtmlFlowOptions {
  const loaded = doc.LoadFontFamily('Times New Roman');
  if (!loaded) throw new Error('The layout diagnostic requires Times New Roman in the system font folders');
  const serif = resolveFamily(loaded);
  const fallback = documentFamilyResolver(doc);
  return {
    resolveFamily: families => families.length === 1 && families[0].toLowerCase() === 'serif'
      ? serif : fallback(families),
  };
}

function measureTypescript(pdf = 'typescript.pdf', rightMargin = marginX, namedSerif = false) {
  const ts = Document.New();
  ts.RegisterSystemFonts();
  const tsPdf = filename(pdf);
  // A render exception is a measurement outcome. Never save the partially
  // allocated pages as though AddHtml had produced a complete filing.
  let result: ReturnType<Document['AddHtml']>;
  try {
    result = ts.AddHtml(html, {
      format, marginLeft: marginX, marginRight: rightMargin, marginTop: marginY, marginBottom: marginY,
      ...(namedSerif ? serifOptions(ts) : {}),
    });
  } catch (error) {
    return { error: String(error), allocatedPages: ts.Pages.length };
  }
  writeFileSync(tsPdf, ts.Save());
  return {
    skipped: countBy(result.skipped, r => r.construct === 'link' ? `${r.construct}:${r.detail}` : r.construct),
    unsupported: countBy(result.unsupported, r => r.property),
    ...measure(tsPdf),
  };
}

const fragmentHrefs = [...html.matchAll(/<a\s+href="(#[^"]+)"/gi)];
const chromium = measure(chromePdf);
const typescript = measureTypescript();
const expectedSections = 1 + [...html.matchAll(explicitBreaks)].length;
const hasSectionStarts = (pdf: ReturnType<typeof measure>) =>
  pdf.sectionPageSpans.length === expectedSections
  && pdf.contentsBacklinks === expectedSections
  && pdf.contentsBacklinksWithin120ptOfTop === expectedSections;
function sectionDeltas(reference: ReturnType<typeof measure>, rendered: ReturnType<typeof measure>) {
  if (!hasSectionStarts(reference) || !hasSectionStarts(rendered)) return undefined;
  return rendered.sectionPageSpans.map((pages, i) => pages - reference.sectionPageSpans[i]);
}

function compareSections(rendered: ReturnType<typeof measureTypescript>) {
  if (!('sectionPageSpans' in rendered)) return undefined;
  const differences = sectionDeltas(chromium, rendered);
  if (differences === undefined) return undefined;
  return {
    equal: differences.filter(difference => difference === 0).length,
    typescriptMore: differences.filter(difference => difference > 0).length,
    typescriptFewer: differences.filter(difference => difference < 0).length,
  };
}

async function measureLayoutDifferences() {
  const areaPdf = filename('print-area-chrome.pdf');
  await printWithChrome('<!doctype html><style>body{margin:0}a{display:block;width:100%;height:12pt}'
    + 'div{margin:8px}#fixed{position:fixed;inset:0;width:auto;height:auto}</style>'
    + '<a href="https://example.com/flow">Flow width</a>'
    + '<div><a href="https://example.com/inset">Flow width with body inset</a></div>'
    + '<a id="fixed" href="https://example.com/fixed">Fixed area</a>', areaPdf);
  const [areaPage] = Document.Open(readFileSync(areaPdf)).Pages;
  const chromeRect = (probe: string) => {
    const rect = areaPage.Annotations.find(annotation => annotation instanceof LinkAnnotation
      && annotation.Action?.type === 'uri' && annotation.Action.uri === `https://example.com/${probe}`)?.Rect;
    if (!rect || rect[2] <= rect[0] || rect[3] <= rect[1]) throw new Error(`Missing the Chrome ${probe} rectangle`);
    return { rect: rect.map(round), width: round(rect[2] - rect[0]), height: round(rect[3] - rect[1]) };
  };
  const flow = chromeRect('flow');
  const flowWithBodyInset = chromeRect('inset');
  const fixed = chromeRect('fixed');
  const typescriptWidth = format.width - 2 * marginX;
  const typescriptBodyWidth = typescriptWidth - 2 * (8 * 0.75);
  // Match the filing's in-flow body box with its two 8 CSS px insets.
  const rightMargin = marginX - (flowWithBodyInset.width - typescriptBodyWidth);

  const footStyle = '<!doctype html><style>body,p{margin:0}</style>';
  const footParagraphs = [
    '<p style="font:10pt/30pt serif">Start</p>',
    '<p style="font-size:8pt">&nbsp;</p>',
    '<p style="font:10pt Times New Roman">Footer</p>',
  ];
  const footHtml = footStyle + footParagraphs.join('');
  const footFormat = PageFormat.custom(120, 51);
  const footPdf = filename('page-foot-chrome.pdf');
  const { paragraphHeights } = await printWithChrome(footHtml, footPdf, {
    format: footFormat, marginX: 0, marginY: 0, measureParagraphs: true,
  });
  const chromeFoot = Document.Open(readFileSync(footPdf));
  const baselines = (doc: Document) => doc.Pages.flatMap((page, i) => page.GetTextFragments().flatMap(fragment => {
    const label = clean(fragment.text);
    return label ? [{ label, page: i + 1, font: fragment.fontName,
      baselineFromTop: round(page.MediaBox[3] - fragment.quad[1]) }] : [];
  }));
  function typescriptFoot(namedSerif: boolean) {
    const configure = () => {
      const doc = Document.New();
      doc.RegisterSystemFonts();
      return { doc, options: namedSerif ? serifOptions(doc) : {} };
    };
    const { doc, options } = configure();
    doc.AddHtml(footHtml, { ...options, format: footFormat,
      marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0 });
    const measuring = configure();
    const heights = footParagraphs.map(markup => {
      const { page } = measuring.doc.AddPage(PageFormat.custom(120, 100));
      return round(page.AddHtml(footStyle + markup, [0, 0, 120, 100], measuring.options).usedHeight);
    });
    return { paragraphHeights: heights, baselines: baselines(Document.Open(doc.Save())) };
  }
  const variants = [
    { name: 'times-new-roman-serif', namedSerif: true, rightMargin: marginX },
    { name: 'chrome-body-width', namedSerif: false, rightMargin },
    { name: 'times-new-roman-serif-and-chrome-body-width', namedSerif: true, rightMargin },
  ];
  const typescriptVariants = variants.map(variant => {
    const rendered = measureTypescript(`${variant.name}.pdf`, variant.rightMargin, variant.namedSerif);
    return { ...variant, rendered, sectionPagination: compareSections(rendered) };
  });
  const [namedSerif] = typescriptVariants;
  const chromeAtTypescriptWidth = printHtml.replace(/<head\b[^>]*>/i, head =>
    `${head}<style>body{width:${typescriptBodyWidth}pt!important}</style>`);
  // Test the difference between the requested content height and Chrome's
  // measured fixed box independently of the blank spacer control.
  const bottomMargin = marginY - (format.height - 2 * marginY - fixed.height);
  const cases = [
    { name: 'chrome-typescript-body-width', bottomMargin: marginY, matchSpacerLeading: false,
      reference: namedSerif.rendered, referenceName: namedSerif.name },
    { name: 'chrome-typescript-width-and-bottom-control', bottomMargin, matchSpacerLeading: false,
      reference: namedSerif.rendered, referenceName: namedSerif.name },
    { name: 'chrome-typescript-width-and-spacer-leading', bottomMargin: marginY, matchSpacerLeading: true,
      reference: typescript, referenceName: 'typescript' },
  ];
  const changedSpans = (deltas: number[] | undefined) => deltas?.flatMap((pageDelta, i) =>
    pageDelta === 0 ? [] : [{ section: sampleSections?.[i] ?? i + 1, pageDelta }]);
  const chromeControls = [];
  for (const control of cases) {
    const pdf = filename(`${control.name}.pdf`);
    const { adjustedSpacers } = await printWithChrome(chromeAtTypescriptWidth, pdf, {
      format, marginX, marginY, bottomMargin: control.bottomMargin, matchSpacerLeading: control.matchSpacerLeading,
    });
    const rendered = measure(pdf);
    chromeControls.push({
      name: control.name, bodyWidth: typescriptBodyWidth, bottomMargin: control.bottomMargin,
      adjustedSpacers, pages: rendered.pages, contentsBacklinks: rendered.contentsBacklinks,
      fromOriginalChrome: changedSpans(sectionDeltas(chromium, rendered)),
      typescriptReference: control.referenceName,
      fromTypeScriptReference: 'sectionPageSpans' in control.reference
        ? changedSpans(sectionDeltas(control.reference, rendered)) : undefined,
    });
  }
  return {
    printArea: {
      chrome: { mediaBox: areaPage.MediaBox, flow, flowWithBodyInset, fixed },
      typescript: { width: typescriptWidth, height: format.height - 2 * marginY, bodyWidth: typescriptBodyWidth },
    },
    pageFoot: {
      chrome: { mediaBox: chromeFoot.Pages[0].MediaBox, paragraphHeights, baselines: baselines(chromeFoot) },
      typescript: typescriptFoot(false),
      typescriptTimesNewRoman: typescriptFoot(true),
    },
    typescriptVariants,
    chromeControls,
  };
}
const metrics = {
  sourceSha256: createHash('sha256').update(sourceBytes).digest('hex'),
  htmlSha256: createHash('sha256').update(html).digest('hex'),
  chromeVersion,
  sampleSections,
  explicitBreaks: expectedSections - 1,
  fragmentHrefCount: fragmentHrefs.length,
  contentsHrefCount: fragmentHrefs.filter(match => match[1] === '#toc').length,
  chromium,
  typescript,
  sectionPagination: compareSections(typescript),
  ...(diagnoseLayout ? { layoutDifferences: await measureLayoutDifferences() } : {}),
  references: references.map(pdf => ({ pdf, ...measure(pdf) })),
};
writeFileSync(filename('metrics.json'), JSON.stringify(metrics, null, 2) + '\n');
