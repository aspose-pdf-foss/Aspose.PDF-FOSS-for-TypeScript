import { randomUUID } from 'node:crypto';
import {
  closeSync, constants, fchmodSync, fsyncSync, lstatSync, openSync,
  readlinkSync, realpathSync, renameSync, unlinkSync, writeFileSync, type BigIntStats, type Stats,
} from 'node:fs';
import { link, lstat, open, readlink, realpath, rename, unlink } from 'node:fs/promises';
import { dirname, isAbsolute, join, parse, sep } from 'node:path';
import { rethrowLimit } from './errors.js';
import { FileByteSource } from './bytesource.js';
import type { PdfOutputSink } from './serializer.js';

// Path operations below use strings. Fail before staging if a filesystem
// name cannot be represented, rather than replacing a different filename.
const pathDecoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function fileParts(path: string) {
  if (!path) throw Object.assign(new Error('Empty output path'), { code: 'ENOENT' });
  const parts = parse(path);
  if (!parts.base || parts.base === '.' || parts.base === '..' || (process.platform !== 'win32' && path.endsWith('/')))
    throw Object.assign(new Error(`Expected a file path: ${path}`), { code: 'EISDIR' });
  return parts;
}

function visitLink(target: string, visited: Set<string>): void {
  if (visited.has(target) || visited.size >= 40)
    throw Object.assign(new Error(`Too many symbolic links: ${target}`), { code: 'ELOOP' });
  visited.add(target);
}

function linkTarget(parent: string, bytes: Buffer): string {
  const name = pathDecoder.decode(bytes);
  // Resolve ".." only after the filesystem resolves any preceding links.
  return isAbsolute(name) ? name : parent + sep + name;
}

function requireRegularFile(target: string, stat: Pick<Stats, 'isFile' | 'isDirectory'>): void {
  if (!stat.isFile())
    throw Object.assign(new Error(`Expected a regular output file: ${target}`),
      { code: stat.isDirectory() ? 'EISDIR' : 'EINVAL' });
}

function siblingPath(target: string): string {
  return join(dirname(target), '.pdf-' + randomUUID() + '.tmp');
}

// Resolve the parent even when the final component (including a link target)
// does not exist yet. rename() on a symlink itself would destroy the link.
function outputTarget(path: string) {
  const visited = new Set<string>();
  for (;;) {
    const { dir, base } = fileParts(path);
    const parent = pathDecoder.decode(realpathSync.native(dir || '.', { encoding: 'buffer' }));
    const target = join(parent, base);
    const stat = lstatSync(target, { bigint: true, throwIfNoEntry: false });
    if (!stat?.isSymbolicLink()) return { target, stat };
    visitLink(target, visited);
    path = linkTarget(parent, readlinkSync(target, { encoding: 'buffer' }));
  }
}

function checkWritableTarget(target: string, stat: BigIntStats | undefined): void {
  if (!stat) return;
  requireRegularFile(target, stat);
  // Rename checks the directory. Also honor file ACLs and read-only attributes.
  closeSync(openSync(target, constants.O_WRONLY | constants.O_NONBLOCK));
}

/** Batch small object and xref fragments. Large stream chunks go straight to
 * the descriptor. The PDF position includes bytes waiting in the buffer. */
function writeStagedPdf(fd: number, produce: (sink: PdfOutputSink) => void): void {
  const buffer = Buffer.allocUnsafe(64 * 1024);
  let used = 0, position = 0;
  const flush = () => {
    if (used) writeFileSync(fd, buffer.subarray(0, used));
    used = 0;
  };
  produce({
    get position() { return position; },
    write(bytes) {
      const end = position + bytes.length;
      if (!Number.isSafeInteger(end)) throw new RangeError('PDF output exceeds the safe integer range');
      if (bytes.length > buffer.length - used) flush();
      if (bytes.length >= buffer.length) writeFileSync(fd, bytes);
      else {
        buffer.set(bytes, used);
        used += bytes.length;
      }
      position = end;
    },
  });
  flush();
}

/** Publish a complete file with one rename on the destination filesystem. */
export function writeFileAtomically(path: string, output: Uint8Array | ((sink: PdfOutputSink) => void)): void {
  const { target, stat } = outputTarget(path);
  checkWritableTarget(target, stat);
  const stage = siblingPath(target);
  const fd = openSync(stage, 'wx', stat ? 0o600 : 0o666);
  let published = false;
  try {
    try {
      let permissions = stat?.mode;
      if (typeof output === 'function') {
        writeStagedPdf(fd, output);
        // Progress callbacks run while staging. Follow links again and honor
        // permission changes before replacing the same destination.
        const current = outputTarget(path);
        if (current.target !== target || current.stat?.dev !== stat?.dev || current.stat?.ino !== stat?.ino)
          throw new Error('PDF output destination changed during serialization');
        checkWritableTarget(target, current.stat);
        permissions = current.stat?.mode;
      } else writeFileSync(fd, output);
      if (permissions !== undefined && process.platform !== 'win32') fchmodSync(fd, Number(permissions & 0o777n));
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    if (stat) FileByteSource.prepareReplacement(target);
    renameSync(stage, target);
    published = true;
  } finally {
    if (!published) unlinkSync(stage);
  }
}

async function outputTargetAsync(path: string, overwrite: boolean) {
  const visited = new Set<string>();
  for (;;) {
    const { dir, base } = fileParts(path);
    const parent = pathDecoder.decode(await realpath(dir || '.', { encoding: 'buffer' }));
    const target = join(parent, base);
    let stat: Stats;
    try {
      stat = await lstat(target);
    } catch (error) {
      rethrowLimit(error);
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { target, stat: undefined };
      throw error;
    }
    // An occupied name includes the final link itself, even if it is dangling.
    if (!overwrite) throw Object.assign(new Error(`Output already exists: ${target}`), { code: 'EEXIST', path: target });
    if (!stat.isSymbolicLink()) return { target, stat };
    visitLink(target, visited);
    path = linkTarget(parent, await readlink(target, { encoding: 'buffer' }));
  }
}

/** Flush the sibling before making it visible at the requested name. */
export async function writeFileAtomicallyAsync(
  path: string, data: Uint8Array | string, overwrite = true, beforePublish?: () => void,
): Promise<void> {
  const { target, stat } = await outputTargetAsync(path, overwrite);
  if (stat) {
    requireRegularFile(target, stat);
    const existing = await open(target, constants.O_WRONLY | constants.O_NONBLOCK);
    await existing.close();
  }
  const stage = siblingPath(target);
  const fd = await open(stage, 'wx', stat ? 0o600 : 0o666);
  let published = false;
  let publicationError: unknown;
  try {
    try {
      await fd.writeFile(data);
      if (stat && process.platform !== 'win32') await fd.chmod(stat.mode & 0o777);
      await fd.sync();
    } finally {
      await fd.close();
    }
    if (overwrite && stat) FileByteSource.prepareReplacement(target);
    beforePublish?.();
    if (overwrite) {
      await rename(stage, target);
    } else {
      // link is an atomic create-if-absent, including if a competitor has
      // claimed the name since lstat. The stage can be unlinked afterwards.
      await link(stage, target);
    }
    published = true;
  } catch (error) {
    rethrowLimit(error);
    publicationError = error;
    throw error;
  } finally {
    if (!published || !overwrite) await removeSibling(stage, target, published, publicationError);
  }
}

async function removeSibling(stage: string, target: string, published: boolean, publicationError: unknown): Promise<void> {
  try {
    await unlink(stage);
  } catch (cleanupError) {
    rethrowLimit(cleanupError);
    const code = (cleanupError as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return;
    if (published) {
      throw Object.assign(new Error(`Output published to ${target}, but could not remove ${stage}`,
        { cause: cleanupError }), { code });
    }
    // Cancellation and resource limits retain their original error identity.
    if (publicationError !== undefined) {
      throw Object.assign(new AggregateError([publicationError, cleanupError],
        `Could not publish ${target} or remove ${stage}`, { cause: publicationError }),
        { code: (publicationError as NodeJS.ErrnoException)?.code });
    }
  }
}
