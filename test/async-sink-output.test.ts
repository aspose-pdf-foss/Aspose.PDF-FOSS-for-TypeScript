import { afterEach, beforeEach, expect, it } from 'vitest';
import { chmod, lstat, mkdtemp, readdir, readFile, rename, rm, stat, symlink, unlink, writeFile } from 'node:fs/promises';
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeFileAtomicallyAsync } from '../src/fileoutput.js';

let dir: string, path: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'async-sink-'));
  path = join(dir, 'out.pdf');
});
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

it('publishes small fragments on either side of a large write after the producer resolves', async () => {
  await writeFile(path, 'old');
  const large = Buffer.alloc(96 * 1024, 97);
  let beforePublish = false;
  await writeFileAtomicallyAsync(path, async sink => {
    sink.write(Buffer.from('head'));
    expect(sink.position).toBe(4);
    sink.write(large);
    expect(await readFile(path, 'utf8')).toBe('old');
    sink.write(Buffer.from('tail'));
    expect(sink.position).toBe(large.length + 8);
  }, true, () => {
    expect(readFileSync(path, 'utf8')).toBe('old');
    beforePublish = true;
  });
  expect(beforePublish).toBe(true);
  expect(await readFile(path)).toEqual(Buffer.concat([Buffer.from('head'), large, Buffer.from('tail')]));
  expect(await readdir(dir)).toEqual(['out.pdf']);
});

it('removes partial output when an asynchronous producer rejects', async () => {
  await writeFile(path, 'old');
  const reason = new Error('stop producing');
  await expect(writeFileAtomicallyAsync(path, async sink => {
    sink.write(Buffer.alloc(96 * 1024));
    await Promise.resolve();
    throw reason;
  })).rejects.toBe(reason);
  expect(await readFile(path, 'utf8')).toBe('old');
  expect(await readdir(dir)).toEqual(['out.pdf']);
});

it('preserves a file replaced during staging', async () => {
  await writeFile(path, 'old');
  await expect(writeFileAtomicallyAsync(path, async sink => {
    sink.write(Buffer.from('new'));
    await rename(path, join(dir, 'original.pdf'));
    await writeFile(path, 'competing output');
  })).rejects.toThrow(/destination changed/i);
  expect(await readFile(path, 'utf8')).toBe('competing output');
  expect((await readdir(dir)).sort()).toEqual(['original.pdf', 'out.pdf']);
});

it('preserves a retargeted symlink and its two absent targets', async ctx => {
  try { await symlink('first.pdf', path, 'file'); }
  catch (error) {
    if (process.platform === 'win32' && (error as NodeJS.ErrnoException).code === 'EPERM') return ctx.skip();
    throw error;
  }
  await expect(writeFileAtomicallyAsync(path, async () => {
    await unlink(path);
    await symlink('second.pdf', path, 'file');
  })).rejects.toThrow(/destination changed/i);
  expect((await lstat(path)).isSymbolicLink()).toBe(true);
  expect(await readdir(dir)).toEqual(['out.pdf']);
});

it.skipIf(process.platform === 'win32')('preserves permissions tightened during staging', async () => {
  await writeFile(path, 'old', { mode: 0o644 });
  await writeFileAtomicallyAsync(path, async sink => {
    sink.write(Buffer.from('new'));
    await chmod(path, 0o600);
  });
  expect((await stat(path)).mode & 0o777).toBe(0o600);
});

it('leaves a competing exclusive-create output at the publication boundary', async () => {
  await expect(writeFileAtomicallyAsync(path, async sink => {
    sink.write(Buffer.from('new'));
  }, false, () => writeFileSync(path, 'winner'))).rejects.toMatchObject({ code: 'EEXIST' });
  expect(await readFile(path, 'utf8')).toBe('winner');
  expect(await readdir(dir)).toEqual(['out.pdf']);
});

it('preserves a destination created after the staged file has flushed', async () => {
  await expect(writeFileAtomicallyAsync(path, async sink => {
    sink.write(Buffer.from('new'));
  }, true, () => writeFileSync(path, 'winner'))).rejects.toThrow(/destination changed/i);
  expect(await readFile(path, 'utf8')).toBe('winner');
  expect(await readdir(dir)).toEqual(['out.pdf']);
});
