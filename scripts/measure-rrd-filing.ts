// Usage is documented in docs/superpowers/notes/2026-12-09-rrd-filing-fidelity.md.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { LinkAnnotation } from '../src/annotation.js';
import { Document, PageFormat } from '../src/index.js';

const [source, chrome, output, ...options] = process.argv.slice(2);
if (!source || !chrome || !output)
  throw new Error('Pass the filing HTML, Chrome executable, output directory, optional --sample and reference PDFs');

const sourceBytes = readFileSync(source);
const filing = /<html\b[\s\S]*?<\/html>/i.exec(sourceBytes.toString('utf8'))?.[0];
if (!filing || !/<head\b[^>]*>/i.test(filing)) throw new Error('Expected the original filing HTML');
const explicitBreaks = /<p\s+style=.page-break-before:always/gi;
const breaks = [...filing.matchAll(explicitBreaks)];
const sampleSections = options[0] === '--sample' ? [1, 2, 3, 7, 11, 19] : undefined;
if (sampleSections && breaks.length < sampleSections.at(-1)!) throw new Error('Filing lacks the selected sections');
const html = sampleSections
  ? sampleSections.map(n => filing.slice(n === 1 ? 0 : breaks[n - 2].index, breaks[n - 1].index)).join('')
    + '</BODY></HTML>'
  : filing;
const references = sampleSections ? options.slice(1) : options;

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

async function printWithChrome() {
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
    await call('Page.setDocumentContent', { frameId: frameTree.frame.id, html: printHtml }, sessionId);
    const { data } = await call<{ data: string }>('Page.printToPDF', {
      paperWidth: format.width / 72, paperHeight: format.height / 72,
      marginLeft: marginX / 72, marginRight: marginX / 72,
      marginTop: marginY / 72, marginBottom: marginY / 72,
      displayHeaderFooter: false, printBackground: true, generateTaggedPDF: false,
    }, sessionId);
    writeFileSync(chromePdf, Buffer.from(data, 'base64'));
    return product;
  } finally {
    browser.kill();
    await exited;
  }
}

const chromeVersion = await printWithChrome();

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

function measureTypescript() {
  const ts = Document.New();
  ts.RegisterSystemFonts();
  const tsPdf = filename('typescript.pdf');
  // A render exception is a measurement outcome. Never save the partially
  // allocated pages as though AddHtml had produced a complete filing.
  let result: ReturnType<Document['AddHtml']>;
  try {
    result = ts.AddHtml(html, {
      format, marginLeft: marginX, marginRight: marginX, marginTop: marginY, marginBottom: marginY,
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
const sectionPageDifferences = 'sectionPageSpans' in typescript
  && hasSectionStarts(chromium) && hasSectionStarts(typescript)
  ? typescript.sectionPageSpans.map((pages, i) => pages - chromium.sectionPageSpans[i])
  : undefined;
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
  sectionPagination: sectionPageDifferences && {
    equal: sectionPageDifferences.filter(difference => difference === 0).length,
    typescriptMore: sectionPageDifferences.filter(difference => difference > 0).length,
    typescriptFewer: sectionPageDifferences.filter(difference => difference < 0).length,
  },
  references: references.map(pdf => ({ pdf, ...measure(pdf) })),
};
writeFileSync(filename('metrics.json'), JSON.stringify(metrics, null, 2) + '\n');
