import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { historicOutput } from '../test/helpers/historic-pdfx-output.js';

const dir = process.argv[2];
if (!dir) throw new Error('Supply an output directory for the four preflight samples');
mkdirSync(dir, { recursive: true });
for (const target of ['1a:2001', '3:2002'] as const) {
  for (const source of ['ghostscript', 'authored'] as const) {
    writeFileSync(join(dir, target.replace(':', '-') + '-' + source + '.pdf'), historicOutput(target, source));
  }
}
