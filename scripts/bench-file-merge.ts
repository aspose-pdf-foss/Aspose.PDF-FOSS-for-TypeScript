/** Run npm run build, then node --import tsx scripts/bench-file-merge.ts. */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import {
  closeSync, existsSync, mkdtempSync, openSync, readdirSync, readSync, rmSync, statfsSync,
  statSync, writeSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

const MiB = 2 ** 20;
const GiB = 2 ** 30;
const qpdf = process.env.QPDF || 'qpdf';
const worker = `
  const [library, output, ...inputs] = process.argv.slice(1);
  const { mergePdfFiles, LoadLimits } = await import(library);
  const limits = LoadLimits.defaults.with({ maxFileBytes: 2 ** 30 + 4096, maxObjectBytes: 2 ** 30 + 4096 });
  const beforeKiB = process.resourceUsage().maxRSS;
  const start = performance.now();
  await mergePdfFiles(inputs, output, { limits });
  console.log(JSON.stringify({ beforeKiB, peakKiB: process.resourceUsage().maxRSS,
    mergeSeconds: (performance.now() - start) / 1000 }));
`;

/** Each page paints a 32768-square grayscale image with one byte per sample.
 * The first four bytes of every MiB encode its index, so skipped, repeated
 * or reordered chunks change the digest even within a single page. */
function writeInput(path: string, width: number, height: number, fill: number): string {
  const fd = openSync(path, 'wx');
  const hash = createHash('sha256');
  const offsets = [0];
  let position = 0;
  function write(bytes: Buffer | string): void {
    const data = typeof bytes === 'string' ? Buffer.from(bytes, 'ascii') : bytes;
    let done = 0;
    while (done < data.length) done += writeSync(fd, data, done, data.length - done);
    position += done;
  }
  function beginObject(): void {
    offsets.push(position);
    write(`${offsets.length - 1} 0 obj\n`);
  }
  function object(body: string): void {
    beginObject();
    write(body + '\nendobj\n');
  }
  try {
    write('%PDF-1.7\n');
    object('<< /Type /Catalog /Pages 2 0 R >>');
    object('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}]` +
      ' /Resources << /XObject << /Im 5 0 R >> >> /Contents 4 0 R >>');
    const paint = `q ${width} 0 0 ${height} 0 0 cm /Im Do Q`;
    object(`<< /Length ${paint.length} >>\nstream\n${paint}\nendstream`);
    beginObject();
    write('<< /Type /XObject /Subtype /Image /Width 32768 /Height 32768' +
      ` /ColorSpace /DeviceGray /BitsPerComponent 8 /Length ${GiB} >>\nstream\n`);
    const chunk = Buffer.alloc(MiB, fill);
    for (let i = 0; i < GiB / MiB; i++) {
      chunk.writeUInt32BE(i);
      write(chunk);
      hash.update(chunk);
    }
    write('\nendstream\nendobj\n');
    const xref = position;
    write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
    for (const offset of offsets.slice(1)) write(`${String(offset).padStart(10, '0')} 00000 n \n`);
    write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return hash.digest('hex');
  } finally { closeSync(fd); }
}

async function imageDigest(output: string, reference: string): Promise<string> {
  assert.match(reference, /^\d+ \d+ R$/);
  const [object, generation] = reference.split(' ');
  const child = spawn(qpdf, [`--show-object=${object},${generation}`, '--raw-stream-data', output],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] });
  const hash = createHash('sha256');
  const [status] = await Promise.all([once(child, 'close'), (async () => {
    for await (const chunk of child.stdout) hash.update(chunk);
  })()]);
  assert.equal(status[0], 0, 'qpdf stream extraction failed');
  return hash.digest('hex');
}

const qpdfVersion = execFileSync(qpdf, ['--version'], { encoding: 'utf8' }).split(/\r?\n/)[0];
const volume = statfsSync(tmpdir());
assert(volume.bsize * volume.bavail >= 4 * GiB + 256 * MiB,
  'Set the system temporary directory to a volume with at least 4.25 GiB free');
const directory = mkdtempSync(join(tmpdir(), 'bench-file-merge-'));
try {
  const inputs = ['z.pdf', 'a.pdf'].map(name => join(directory, name));
  const boxes = [[0, 0, 420, 297], [0, 0, 297, 420]];
  const digests = inputs.map((path, i) => writeInput(path, boxes[i][2], boxes[i][3], 65 + i));
  const output = join(directory, 'merged.pdf');
  const library = new URL('../dist/index.js', import.meta.url).href;
  const result = execFileSync(process.execPath, ['--input-type=module', '-e', worker, library, output, ...inputs],
    { encoding: 'utf8', windowsHide: true });
  assert.deepEqual(readdirSync(directory).sort(), inputs.concat(output).map(path => basename(path)).sort());
  const outputBytes = statSync(output).size;
  assert(outputBytes > 2 * GiB);
  const tail = Buffer.alloc(256);
  const fd = openSync(output, 'r');
  try { assert.equal(readSync(fd, tail, 0, tail.length, outputBytes - tail.length), tail.length); }
  finally { closeSync(fd); }
  const startxref = Number(/startxref\s+(\d+)\s+%%EOF\s*$/.exec(tail.toString('latin1'))?.[1]);
  assert(startxref > 2 * GiB && startxref < outputBytes);

  const report = JSON.parse(execFileSync(qpdf,
    ['--json', '--json-key=pages', '--json-key=qpdf', '--json-stream-data=none', output],
    { encoding: 'utf8', windowsHide: true }));
  assert.equal(report.pages.length, 2);
  for (const [i, page] of report.pages.entries()) {
    assert.deepEqual(report.qpdf[1][`obj:${page.object}`].value['/MediaBox'], boxes[i]);
    assert.equal(page.images.length, 1);
    assert.equal(await imageDigest(output, page.images[0].object), digests[i]);
  }
  console.log(JSON.stringify({ node: process.version, platform: process.platform, arch: process.arch,
    qpdfVersion, inputBytes: inputs.map(path => statSync(path).size), outputBytes, startxref,
    boxes, digests, ...JSON.parse(result) }, null, 2));
} finally {
  rmSync(directory, { recursive: true, force: true });
  assert.equal(existsSync(directory), false);
}
