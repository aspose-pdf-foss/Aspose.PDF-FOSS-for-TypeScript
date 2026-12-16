import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

it('terminates on every prefix of the truncated JPX and a complete control', () => {
  // A Vitest timer alone cannot interrupt a synchronous packet parser.
  const probe = fileURLToPath(new URL('./helpers/jpx-truncation.ts', import.meta.url));
  const child = spawnSync(process.execPath, ['--import', 'tsx', probe], {
    timeout: 5000, killSignal: 'SIGKILL', encoding: 'utf8',
  });
  if (child.error) throw child.error;
  expect(child.status, child.stderr).toBe(0);
}, 10_000);
