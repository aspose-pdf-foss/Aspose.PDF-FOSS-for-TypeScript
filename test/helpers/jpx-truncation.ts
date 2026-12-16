import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PdfParseError } from '../../src/errors.js';
import { decodeJpx, JpxWork } from '../../src/jpx.js';
import { lossless_gray_j2k, lossless_gray_rgb } from './jpx-fixtures.js';

const sample = readFileSync(new URL('../fixtures/jpx/ext_truncated.j2k', import.meta.url));
assert.equal(createHash('sha256').update(sample).digest('hex'),
  '2a7607a217e11d95d725a53be6a1a2068da3debb91fbe3c46b27ab56dd506a25');
for (let end = sample.length; end >= 0; end--) {
  const work = new JpxWork();
  assert.throws(() => decodeJpx(sample.subarray(0, end), undefined, {}, work), PdfParseError, `cut at ${end}`);
  assert.ok(work.markers <= 7 && work.packets <= 24);
  assert.ok(work.markerBytes + work.packetBytes <= end);
  assert.equal(work.tier1Bytes, 0);
  assert.equal(work.coefficientVisits, 0);
  if (end === sample.length) {
    assert.equal(work.markers, 7);
    assert.equal(work.markerBytes, 137);
    assert.equal(work.packets, 24);
  }
}

// The control's last packet ends at 162. Losing only EOC still leaves
// all of its declared tile-part bytes intact.
for (let end = 0; end < 162; end++) {
  const work = new JpxWork();
  assert.throws(() => decodeJpx(lossless_gray_j2k.subarray(0, end), undefined, {}, work), PdfParseError, `gray cut at ${end}`);
  assert.ok(work.markers <= 7 && work.packets <= 4);
  assert.ok(work.markerBytes + work.packetBytes <= end);
  assert.equal(work.coefficientVisits, 0);
}
for (const end of [162, 163, 164]) {
  const work = new JpxWork();
  assert.deepEqual(decodeJpx(lossless_gray_j2k.subarray(0, end), undefined, {}, work).data, lossless_gray_rgb.data);
  assert.equal(work.markerBytes + work.packetBytes, 162);
  assert.equal(work.packets, 4);
  assert.ok(work.tier1Bytes > 0 && work.tier1Bytes < work.packetBytes);
  // Maximum exponent 10 plus one extra guard plane, first pass cleanup only.
  assert.ok(work.coefficientVisits > 0 && work.coefficientVisits <= 16 * 16 * 31);
}

// The first nine packets are empty. No usable body exists until packet 10
// ends at tile byte 81. A partial packet must never supply any MQ data.
const recover = { recover: true };
assert.throws(() => decodeJpx(sample.subarray(0, 137 + 80), undefined, recover), PdfParseError);
const first = decodeJpx(sample.subarray(0, 137 + 81), undefined, recover);
assert.equal(first.recovery?.completePackets, 10);

// Packet 24 spans multiple blocks. Every cut in it must give exactly the
// pixels we got at its start, even after the first contribution fits.
const boundary = 137 + 825;
const prefix = decodeJpx(sample.subarray(0, boundary), undefined, recover);
assert.equal(prefix.recovery?.reason, 'truncated-header');
for (let end = boundary + 1; end <= sample.length; end++) {
  const work = new JpxWork();
  const got = decodeJpx(sample.subarray(0, end), undefined, recover, work);
  assert.equal(Buffer.compare(got.data, prefix.data), 0, `partial packet leaked at ${end}`);
  assert.equal(got.recovery?.completePackets, 23);
  assert.equal(work.packets, 24);
  assert.ok(work.markerBytes + work.packetBytes <= end);
  assert.equal(work.tier1Bytes, 769);
  assert.equal(work.coefficientVisits, 25860);
}
