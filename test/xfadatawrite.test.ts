import { describe, expect, it } from 'vitest';
import { PdfParseError, ResourceLimitError, UnsupportedFeatureError } from '../src/errors.js';
import { LoadLimits } from '../src/loadlimits.js';
import { editXfaDatasetXml } from '../src/xfadatawrite.js';
import { parseNsXml, nsAttr } from '../src/xmlns.js';
import { parseXml } from '../src/xml.js';

const xfa = 'http://www.xfa.org/schema/xfa-data/1.0/';
const packet = (body: string) => `<d:datasets xmlns:d="${xfa}"><d:data>${body}</d:data></d:datasets>`;
const encode = (text: string) => new TextEncoder().encode(text);
const limits = LoadLimits.defaults;
const image = { bytes: Uint8Array.of(0, 255, 254, 1), contentType: 'image/png' };

describe('editXfaDatasetXml', () => {
  it('preserves comments and processing instructions interleaved with a wrapped scalar', () => {
    const xml = packet('<f><value><!--start-->a<?record id?><![CDATA[b<!--literal-->]]><!--last--></value></f>');
    const edited = editXfaDatasetXml(encode(xml), false, 'f[0]', 'new', limits);
    const expected = packet('<f><value><!--start-->new<?record id?><!--last--></value></f>');
    expect(edited).toEqual(encode(expected));
  });
  it('changes only the indexed, dotted-name datum in an XDP, including its single value wrapper', () => {
    const prefix = '\uFEFF<?xml version="1.0"?>\r\n<xdp><other>É🙂</other>';
    const xml = prefix + packet("<Form><a.b>first</a.b><skip/><a.b k='1'>\r\n<value xml:lang='en'>" +
      '<![CDATA[old]]></value>\r\n</a.b></Form>') + '<other><!--old--></other></xdp>\r\n';
    const result = editXfaDatasetXml(encode(xml), true, 'Form[0].a.b[1]', 'A<&\r🙂', limits);
    expect(result).toEqual(encode(xml.replace('<![CDATA[old]]>', 'A&lt;&amp;&#xD;🙂')));
  });

  it('replaces external image metadata on a self-closing leaf, preserving unrelated attributes', () => {
    const xml = packet("<photo tag='a&gt;b' d:contentType='image/jpeg' href='old.jpg' d:transferEncoding='none'/>");
    const out = editXfaDatasetXml(encode(xml), false, 'photo[0]', image, limits);
    const photo = parseNsXml(out).children[0].children[0];
    expect(nsAttr(photo, xfa, 'contentType')).toBe('image/png');
    expect(nsAttr(photo, '', 'tag')).toBe('a>b');
    expect(nsAttr(photo, '', 'href')).toBeUndefined();
    expect(nsAttr(photo, xfa, 'transferEncoding')).toBeUndefined();
    expect(photo.text).toBe('AP/+AQ==');
    const scalar = editXfaDatasetXml(out, false, 'photo[0]', 'caption', limits);
    expect(parseNsXml(scalar).children[0].children[0].attrs.has(xfa + ' contentType')).toBe(false);
  });

  it('declares a free image namespace prefix when xfa already has another meaning', () => {
    const xml = '<datasets xmlns:xfa="urn:other"><data><photo xfa:contentType="private"/></data></datasets>';
    const out = editXfaDatasetXml(encode(xml), false, 'photo[0]', image, limits);
    const photo = parseNsXml(out, limits, { completeDocument: true }).children[0].children[0];
    expect(nsAttr(photo, xfa, 'contentType')).toBe('image/png');
    expect(nsAttr(photo, 'urn:other', 'contentType')).toBe('private');
    expect(photo.text).toBe('AP/+AQ==');
    expect(parseXml(out, limits, { completeDocument: true }).children[0].children[0].text).toBe('AP/+AQ==');
  });

  it('updates image metadata inherited from the XDP opening tag in a packet array', () => {
    const preamble = '<?xml version="1.0"?><!-- pre --><x:xdp xmlns:x="http://ns.adobe.com/xdp/"' +
      ` xmlns:meta="${xfa}" description="a>b">\n`;
    const xml = '<meta:datasets><meta:data><photo meta:contentType="image/jpeg" meta:transferEncoding="cdata"/>' +
      '</meta:data></meta:datasets>';
    const out = editXfaDatasetXml(encode(xml), false, 'photo[0]', image, limits, encode(preamble));
    expect(new TextDecoder().decode(out)).toBe('<meta:datasets><meta:data><photo meta:contentType="image/png">' +
      'AP/+AQ==</photo></meta:data></meta:datasets>');
  });

  it('retains prefixed links and contentEncoding when embedding an image', () => {
    const attrs = 'xmlns:link="http://www.w3.org/1999/xlink" link:href="other" d:href="related" d:contentEncoding="keep"';
    const xml = packet(`<photo ${attrs} href="old.bmp" d:contentType="image/bmp"/>`);
    const out = editXfaDatasetXml(encode(xml), false, 'photo[0]', image, limits);
    expect(new TextDecoder().decode(out)).toBe(packet(`<photo ${attrs} d:contentType="image/png">AP/+AQ==</photo>`));
  });

  it('clears XML Schema nil markers that would hide the new scalar or image', () => {
    const xml = encode(packet('<f xmlns:n="http://www.w3.org/2001/XMLSchema-instance" n:nil="true"/>'));
    for (const value of ['replacement', image]) {
      const out = editXfaDatasetXml(xml, false, 'f[0]', value, limits);
      expect(nsAttr(parseNsXml(out).children[0].children[0], 'http://www.w3.org/2001/XMLSchema-instance', 'nil')).toBeUndefined();
    }
  });

  it('preserves ordinary scalar metadata and links when replacing plain text', () => {
    const xml = packet('<f d:contentType="text/plain" href="record/23">old</f>');
    const out = editXfaDatasetXml(encode(xml), false, 'f[0]', 'new', limits);
    expect(out).toEqual(encode(xml.replace('>old<', '>new<')));
  });

  it('refuses to turn a single value child into an image with metadata on its parent', () => {
    expect(() => editXfaDatasetXml(encode(packet('<f><value/></f>')), false, 'f[0]', image, limits))
      .toThrow(UnsupportedFeatureError);
  });

  it('refuses a group, an absent path, and a multi-select or structured value', () => {
    const xml = encode(packet('<group d:dataNode="dataGroup"/><options><value>A</value><value>B</value></options>' +
      '<nested><value><x/></value></nested>'));
    for (const path of ['missing[0]', 'options', 'options[00]', 'group[0]', 'options[0].value[0]'])
      expect(() => editXfaDatasetXml(xml, false, path, '', limits)).toThrow(RangeError);
    for (const path of ['options[0]', 'nested[0]'])
      expect(() => editXfaDatasetXml(xml, false, path, '', limits)).toThrow(UnsupportedFeatureError);
  });

  it('rejects ambiguous packets, duplicate data roots and malformed XML', () => {
    for (const [xml, single] of [
      ['<xdp>' + packet('<f/>') + packet('<f/>') + '</xdp>', true],
      ['<datasets><data><f/></data><data><f/></data></datasets>', false],
      [packet('<f/>') + '<extra/>', false],
    ] as const)
      expect(() => editXfaDatasetXml(encode(xml), single, 'f[0]', '', limits)).toThrow(PdfParseError);
  });

  it('rejects illegal XML characters, wrong image media types and edits exceeding output limits', () => {
    const xml = encode(packet('<f/>'));
    for (const value of ['\u0000', '\ud800', { ...image, contentType: 'text/html' }])
      expect(() => editXfaDatasetXml(xml, false, 'f[0]', value, limits)).toThrow(TypeError);
    const bounded = limits.with({ maxDecodedStreamBytes: xml.length + 5 });
    expect(() => editXfaDatasetXml(xml, false, 'f[0]', '&'.repeat(10), bounded)).toThrow(ResourceLimitError);
    expect(() => editXfaDatasetXml(xml, false, 'f[0]', image, bounded)).toThrow(ResourceLimitError);
    expect(() => editXfaDatasetXml(xml, false, 'f[0]', image, limits.with({ maxContainerItems: 4 }))).toThrow(ResourceLimitError);
  });
});
