import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { historicOutput } from './helpers/historic-pdfx-output.js';

const digests = JSON.parse(readFileSync(new URL('./fixtures/pdfx/historic-output.json', import.meta.url), 'utf8'));

for (const target of ['1a:2001', '3:2002'] as const) {
  for (const source of ['ghostscript', 'authored'] as const) {
    it(`reproduces the independently preflighted ${source} PDF/X-${target} output`, () => {
      expect(createHash('sha256').update(historicOutput(target, source)).digest('hex')).toBe(digests[target][source]);
    });
  }
}
