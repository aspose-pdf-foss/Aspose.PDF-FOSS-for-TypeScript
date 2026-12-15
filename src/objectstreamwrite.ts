import { deflateSync } from 'node:zlib';
import type { OperationContext, OperationSteps } from './operation.js';
import { enc, serializeValue } from './serialize.js';
import { name, type PdfObject, type PdfStream } from './types.js';

/** Members and their references use final file numbers. Header offsets count
 * bytes from /First. Any encryption applies to the finished stream as a unit. */
export function* objectStreamSteps(
  numbers: readonly number[], value: (num: number, index: number) => PdfObject, context: OperationContext,
): OperationSteps<PdfStream> {
  let header = '', length = 0;
  const bodies: string[] = [];
  for (const num of numbers) {
    header += `${num} ${length} `;
    const body = serializeValue(value(num, bodies.length));
    bodies.push(body);
    length += enc(body).length + 1; // newline between members
    yield context.progress('groups', bodies.length, numbers.length);
  }
  return {
    kind: 'stream',
    dict: new Map<string, PdfObject>([
      ['Type', name('ObjStm')], ['N', numbers.length], ['First', header.length],
      ['Filter', name('FlateDecode')],
    ]),
    raw: new Uint8Array(deflateSync(header + bodies.join('\n'))),
  };
}
