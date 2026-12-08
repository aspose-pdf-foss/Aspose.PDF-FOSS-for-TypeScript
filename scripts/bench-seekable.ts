/** Run npm run build, then node --import tsx scripts/bench-seekable.ts.
 * The parent creates the fixtures. Each measurement gets a fresh Node process
 * loading the same compiled library, without the TypeScript loader. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeSeekablePdf } from '../test/helpers/seekable-pdf.js';

const worker = `
  import { readFileSync } from 'node:fs';
  const [library, path, mode] = process.argv.slice(1);
  const { Document } = await import(library);
  const before = process.resourceUsage().maxRSS;
  const doc = mode === 'file' ? Document.OpenFile(path) : Document.Open(readFileSync(path));
  try {
    if (doc.GetMetadata().title !== 'Seekable' || doc.Pages.length !== 1) throw Error('fixture mismatch');
    console.log(JSON.stringify({ beforeKiB: before, peakKiB: process.resourceUsage().maxRSS }));
  } finally { doc.Close(); }
`;
const dir = mkdtempSync(join(tmpdir(), 'bench-seekable-'));
try {
  for (const payloadMiB of [64, 192]) {
    const path = join(dir, `opaque-${payloadMiB}.pdf`);
    writeSeekablePdf(path, payloadMiB * 1024 * 1024);
    for (const mode of ['file', 'bytes']) {
      const library = new URL('../dist/index.js', import.meta.url).href;
      const measurement = execFileSync(process.execPath, ['--input-type=module', '-e', worker, library, path, mode],
        { encoding: 'utf8' });
      console.log(JSON.stringify({ node: process.version, platform: process.platform, arch: process.arch,
        payloadMiB, mode, ...JSON.parse(measurement) }));
    }
  }
} finally { rmSync(dir, { recursive: true, force: true }); }
