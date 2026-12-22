import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pdfx4Probe, probes } from '../test/helpers/pdfx4-probes.js';

const dir = process.argv[2];
if (!dir) throw new Error('Supply an output directory for the PDF/X-4 probes');
mkdirSync(dir, { recursive: true });
for (const kind of probes) {
  const bytes = pdfx4Probe(kind).Save();
  const file = kind + '.pdf';
  writeFileSync(join(dir, file), bytes);
  console.log(createHash('sha256').update(bytes).digest('hex'), file);
}
