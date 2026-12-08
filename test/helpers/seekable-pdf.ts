import { closeSync, openSync, writeSync } from 'node:fs';

/** Place the xref past an opaque stream without allocating its payload in the fixture builder. */
export function writeSeekablePdf(path: string, payloadBytes = 64 * 1024 * 1024, payloadTail = ''): void {
  if (payloadTail.length > payloadBytes) throw new RangeError('Fixture tail exceeds payload length');
  const fd = openSync(path, 'w');
  let position = 0;
  const offsets = [0];
  const write = (value: string) => {
    const bytes = Buffer.from(value, 'ascii');
    let done = 0;
    while (done < bytes.length) done += writeSync(fd, bytes, done, bytes.length - done, position + done);
    position += done;
  };
  const object = (body: string) => {
    offsets.push(position);
    write(`${offsets.length - 1} 0 obj\n${body}\nendobj\n`);
  };
  try {
    write('%PDF-1.7\n');
    object('<< /Type /Catalog /Pages 2 0 R >>');
    object('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    object('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 123 456] /Resources << >> /Contents 4 0 R >>');
    object('<< /Length 3 >>\nstream\nq Q\nendstream');
    offsets.push(position);
    write(`5 0 obj\n<< /Length ${payloadBytes} >>\nstream\n`);
    position += payloadBytes - payloadTail.length;
    write(payloadTail);
    write('\nendstream\nendobj\n');
    object('<< /Title (Seekable) >>');
    const xref = position;
    write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
    for (const offset of offsets.slice(1)) write(`${String(offset).padStart(10, '0')} 00000 n \n`);
    write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  } finally { closeSync(fd); }
}
