// Usage: node scripts/gen-flex-goldens.mjs <path-to-chrome> [flex|grid|grid-placement|subgrid|transform]
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

const executable = process.argv[2];
if (!executable) throw new Error('Pass the path to the Chrome executable');
const suite = process.argv[3] ?? 'flex';
if (!['flex', 'grid', 'grid-placement', 'subgrid', 'transform'].includes(suite))
  throw new Error('Pass flex, grid, grid-placement, subgrid or transform');
const display = suite === 'grid-placement' || suite === 'subgrid' ? 'grid' : suite;
const file = new URL(`../test/fixtures/css-${suite}/goldens.json`, import.meta.url);
const fixture = JSON.parse(await readFile(file, 'utf8'));
const profile = await mkdtemp(join(tmpdir(), `${display}-goldens-`));
const browser = spawn(executable, [
  '--headless', '--disable-gpu', '--no-first-run', '--disable-background-networking',
  '--remote-debugging-pipe', `--user-data-dir=${profile}`,
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const incoming = browser.stdio[4];
const outgoing = browser.stdio[3];
let nextId = 0;
const pending = new Map();
let buffer = '';
incoming.setEncoding('utf8');
incoming.on('data', (chunk) => {
  buffer += chunk;
  for (let end = buffer.indexOf('\0'); end >= 0; end = buffer.indexOf('\0')) {
    const message = JSON.parse(buffer.slice(0, end));
    buffer = buffer.slice(end + 1);
    const promise = pending.get(message.id);
    if (!promise) continue;
    pending.delete(message.id);
    if (message.error) promise.reject(new Error(message.error.message));
    else promise.resolve(message.result);
  }
});
const exited = once(browser, 'close');
exited.then(([code]) => {
  for (const promise of pending.values()) promise.reject(new Error(`Chrome exited with code ${code}`));
}, (error) => {
  for (const promise of pending.values()) promise.reject(error);
});
function call(method, params = {}, sessionId) {
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    outgoing.write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });
}

try {
  const { product } = await call('Browser.getVersion');
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
  await call('Emulation.setEmulatedMedia', { media: 'print' }, sessionId);
  await call('Emulation.setDeviceMetricsOverride', {
    width: 320, height: 260, deviceScaleFactor: 1, mobile: false,
  }, sessionId);
  fixture.chrome = product;
  if (display === 'transform') {
    const expression = `(() => {
      document.open();
      document.write(${JSON.stringify(fixture.html)});
      document.close();
      const { a, b, c, d, e, f } = new DOMMatrix(getComputedStyle(document.getElementById('box')).transform);
      const { left, top, right, bottom } = document.querySelector('input').getBoundingClientRect();
      return { matrix: [a, b, c, d, e, f], widget: [left, top, right, bottom] };
    })()`;
    const { result, exceptionDetails } = await call('Runtime.evaluate',
      { expression, returnByValue: true }, sessionId);
    if (exceptionDetails) throw new Error(JSON.stringify(exceptionDetails));
    Object.assign(fixture, result.value);
  }
  for (const fx of fixture.cases ?? []) {
    const expression = `(() => {
      document.open();
      document.write('<!doctype html><style>html,body{margin:0}</style>');
      document.close();
      const container = document.body.appendChild(document.createElement('div'));
      container.style.cssText = 'display:${display};' + ${JSON.stringify(fx.container)};
      return ${JSON.stringify(fx.items)}.map((style) => {
        const item = container.appendChild(document.createElement('span'));
        item.style.cssText = style;
        return item;
      }).map((item) => {
        const { x, y, width, height } = item.getBoundingClientRect();
        return [x, y, width, height];
      });
    })()`;
    const { result, exceptionDetails } = await call('Runtime.evaluate',
      { expression, returnByValue: true }, sessionId);
    if (exceptionDetails) throw new Error(JSON.stringify(exceptionDetails));
    fx.rects = result.value;
  }
  for (const fx of fixture.inlineCases ?? []) {
    const expression = `(() => {
      document.open();
      document.write('<!doctype html><style>html,body{margin:0}</style>' + ${JSON.stringify(fx.html)});
      document.close();
      return ${JSON.stringify(fx.items)}.map((id) => {
        const { x, y, width, height } = document.getElementById(id).getBoundingClientRect();
        return [x, y, width, height];
      });
    })()`;
    const { result, exceptionDetails } = await call('Runtime.evaluate',
      { expression, returnByValue: true }, sessionId);
    if (exceptionDetails) throw new Error(JSON.stringify(exceptionDetails));
    fx.rects = result.value;
  }
  await writeFile(file, JSON.stringify(fixture, null, 2) + '\n');
} finally {
  browser.kill();
  await exited;
  await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}
