// Passive media. A filespec here belongs to the annotation, never the
// catalog /EmbeddedFiles tree. Only GetBytes decodes a stream.
import type { Document } from './document.js';
import { Attachment, buildEmbeddedFilespec, filespecName, readFilespecBytes } from './embeddedfile.js';
import { PdfParseError, rethrowLimit } from './errors.js';
import { decodePdfByteString, decodePdfText, encodePdfByteString, encodePdfText } from './metadata.js';
import { flatNameNode, lookupNameTree, nameTreeEntries } from './nametree.js';
import {
  isArray, isDict, isName, isString, name, type PdfDict, type PdfObject, type PdfRef, type PdfString,
} from './types.js';

/** A named embedded asset supplied by the caller. The name is never opened. */
export interface MediaFile {
  name: string;
  bytes: Uint8Array;
  mimeType?: string;
}

interface MediaOptions {
  rect: [number, number, number, number];
  contents?: string;
}

/** Sample data and format for a sound annotation. Defaults to mono, 8-bit Raw. */
export interface SoundOptions extends MediaOptions {
  bytes: Uint8Array;
  /** Samples per second. */
  rate: number;
  channels?: number;
  bits?: number;
  encoding?: 'Raw' | 'Signed' | 'muLaw' | 'ALaw';
  icon?: 'Speaker' | 'Mic';
}

/** A movie annotation can refer to an external path or embed the supplied bytes. */
export interface MovieOptions extends MediaOptions {
  /** External path when bytes are omitted. Never opened. */
  name: string;
  bytes?: Uint8Array;
  mimeType?: string;
  title?: string;
  aspect?: [number, number];
  rotate?: number;
  poster?: boolean;
}

/** An embedded clip and MIME type for the screen's primary rendition action. */
export interface ScreenOptions extends MediaOptions, MediaFile {
  mimeType: string;
  title?: string;
  renditionName?: string;
  /** PDF rendition operation. Defaults to 0. */
  operation?: 0 | 1 | 2 | 3 | 4;
}

/** Primary media file and optional supporting assets. Activation settings
 *  describe viewer behaviour. The library never plays the content. */
export interface RichMediaOptions extends MediaOptions, MediaFile {
  type: 'Video' | 'Sound' | 'Flash' | '3D';
  /** Image bytes for the static preview. Omit to draw a play symbol. */
  poster?: Uint8Array;
  /** Optional Flash player file for Video or Sound. Stored, never executed. */
  player?: MediaFile;
  /** Additional named files. These do not select a player or set the preview. */
  assets?: readonly MediaFile[];
  activateOn?: 'XA' | 'PO' | 'PV';
  deactivateOn?: 'XD' | 'PC' | 'PI';
  flashVars?: string;
}

export function asDict(doc: Document, value: PdfObject | undefined): PdfDict | undefined {
  const d = doc.resolve(value);
  return isDict(d) ? d : undefined;
}

export function mediaName(doc: Document, d: PdfDict | undefined, key: string): string | undefined {
  const value = doc.resolve(d?.get(key));
  return isName(value) ? value.name : undefined;
}

export function mediaNumber(doc: Document, d: PdfDict | undefined, key: string): number | undefined {
  const value = doc.resolve(d?.get(key));
  return typeof value === 'number' ? value : undefined;
}

export function checkChoice(key: string, value: string, choices: readonly string[]): string {
  if (!choices.includes(value)) throw new RangeError(`invalid ${key}`);
  return value;
}

export function checkMediaFile(file: MediaFile | MovieOptions, allowExternal = false): void {
  if (typeof file.name !== 'string' || !file.name) throw new TypeError('media name must be a non-empty string');
  if (!(file.bytes instanceof Uint8Array) && !(allowExternal && file.bytes === undefined))
    throw new TypeError('media bytes must be a Uint8Array');
  if (file.mimeType !== undefined && (typeof file.mimeType !== 'string' || !file.mimeType || file.mimeType.includes('\0')))
    throw new TypeError('invalid media mimeType');
}

const byteString = (s: string): PdfString => ({ kind: 'string', bytes: encodePdfByteString(s) });

/** /UF needs 1.7. RichMedia is native in PDF 2.0. Use the catalog so
 * incremental saves also advertise the minimum version. */
export function mediaFileRef(doc: Document, file: MediaFile | MovieOptions): PdfRef {
  if (Number(doc.Version) < 1.7) doc.catalog().set('Version', name('1.7'));
  const fs = file.bytes === undefined
    ? new Map<string, PdfObject>([
      ['Type', name('Filespec')], ['F', byteString(file.name)],
      ['UF', { kind: 'string', bytes: encodePdfText(file.name) }],
    ])
    : buildEmbeddedFilespec(file.bytes, file.name, { mimeType: file.mimeType, compress: true }, o => doc.allocObject(o));
  return doc.allocObject(fs);
}

/** A media file specification. Key is the asset-tree key, independent of /UF and /F. */
export class MediaAsset {
  /** @internal */
  constructor(
    private readonly doc: Document,
    readonly Dict: PdfDict | undefined,
    readonly Key?: string,
    private readonly path?: string,
  ) {}

  get FileName(): string { return this.Dict ? filespecName(this.doc, this.Dict) || this.Key || '' : this.path ?? ''; }
  get Embedded(): boolean { return !!asDict(this.doc, this.Dict?.get('EF')); }
  get MimeType(): string | undefined { return this.Dict && new Attachment(this.doc, this.Dict).MimeType; }

  /** Decode embedded bytes on demand under the document's limits.
   *  An external file raises PdfParseError without accessing the path. */
  GetBytes(): Uint8Array {
    if (!this.Dict || !this.Embedded) throw new PdfParseError('media file is not embedded');
    return new Uint8Array(readFilespecBytes(this.doc, this.Dict));
  }
}

export function mediaAsset(doc: Document, obj: PdfObject | undefined, key?: string): MediaAsset | undefined {
  const file = doc.resolve(obj);
  if (isDict(file)) return new MediaAsset(doc, file, key);
  if (isString(file)) return new MediaAsset(doc, undefined, key, decodePdfByteString(file.bytes));
  return undefined;
}

/** A screen's /Rendition action with a media rendition and a data clip. */
export interface MediaRendition {
  dict: PdfDict;
  name?: string;
  operation?: number;
  contentType?: string;
  asset?: MediaAsset;
}

export function readRendition(doc: Document, annotation: PdfDict): MediaRendition | undefined {
  const action = asDict(doc, annotation.get('A'));
  if (!action || mediaName(doc, action, 'S') !== 'Rendition') return undefined;
  const dict = asDict(doc, action.get('R'));
  if (!dict || mediaName(doc, dict, 'S') !== 'MR') return undefined;
  const clip = asDict(doc, dict.get('C'));
  if (!clip || mediaName(doc, clip, 'S') !== 'MCD') return undefined;
  const title = doc.resolve(dict.get('N'));
  const type = doc.resolve(clip.get('CT'));
  return {
    dict, name: isString(title) ? decodePdfText(title.bytes) : undefined,
    operation: mediaNumber(doc, action, 'OP'),
    contentType: isString(type) ? decodePdfByteString(type.bytes) : undefined,
    asset: mediaAsset(doc, clip.get('D')),
  };
}

export function renditionAction(doc: Document, screen: PdfRef, opts: ScreenOptions): PdfDict {
  const clip: PdfDict = new Map<string, PdfObject>([
    ['Type', name('MediaClip')], ['S', name('MCD')], ['CT', byteString(opts.mimeType)],
    ['D', mediaFileRef(doc, opts)],
  ]);
  const rendition: PdfDict = new Map<string, PdfObject>([
    ['Type', name('Rendition')], ['S', name('MR')], ['C', clip],
  ]);
  if (opts.renditionName !== undefined)
    rendition.set('N', { kind: 'string', bytes: encodePdfText(opts.renditionName) });
  return new Map<string, PdfObject>([
    ['Type', name('Action')], ['S', name('Rendition')], ['OP', opts.operation ?? 0],
    ['AN', screen], ['R', rendition],
  ]);
}

export function richAssets(doc: Document, annotation: PdfDict): MediaAsset[] {
  const content = asDict(doc, annotation.get('RichMediaContent'));
  const files: MediaAsset[] = [];
  for (const [key, file] of nameTreeEntries(doc, content?.get('Assets'))) {
    const asset = mediaAsset(doc, file, decodePdfByteString(key.bytes));
    if (asset) files.push(asset);
  }
  return files;
}

export function richSetting(doc: Document, annotation: PdfDict, key: string): PdfDict | undefined {
  const settings = asDict(doc, annotation.get('RichMediaSettings'));
  return asDict(doc, settings?.get(key));
}

export function setRichCondition(doc: Document, annotation: PdfDict, key: 'Activation' | 'Deactivation', value: string): void {
  // Copy both levels so editing a shared settings dictionary affects one annotation.
  const settings = new Map(asDict(doc, annotation.get('RichMediaSettings')));
  const event = new Map(asDict(doc, settings.get(key)));
  event.set('Condition', name(value));
  settings.set(key, event);
  annotation.set('RichMediaSettings', settings);
  doc.markModified();
}

function firstDict(doc: Document, array: PdfObject | undefined): PdfDict | undefined {
  const items = doc.resolve(array);
  return isArray(items) ? asDict(doc, items[0]) : undefined;
}

export function richConfiguration(doc: Document, annotation: PdfDict): PdfDict | undefined {
  const selected = asDict(doc, richSetting(doc, annotation, 'Activation')?.get('Configuration'));
  const content = asDict(doc, annotation.get('RichMediaContent'));
  return selected ?? firstDict(doc, content?.get('Configurations'));
}

export function richInstance(doc: Document, annotation: PdfDict): PdfDict | undefined {
  return firstDict(doc, richConfiguration(doc, annotation)?.get('Instances'));
}

/** A Flash instance under a video or sound configuration holds the player.
 *  A native Flash configuration instead holds the content itself. */
export function usesRichPlayer(doc: Document, annotation: PdfDict, instance: PdfDict | undefined): boolean {
  if (mediaName(doc, instance, 'Subtype') !== 'Flash') return false;
  const type = mediaName(doc, richConfiguration(doc, annotation), 'Subtype');
  return type === 'Video' || type === 'Sound';
}

/** Resolve only a local asset key. Never interpret a source as a path or URL. */
function richSource(vars: string | undefined): string | undefined {
  const sources = vars?.split('&').filter(pair => pair.startsWith('src='));
  if (sources?.length !== 1) return undefined;
  const value = sources[0].slice(4);
  try { return decodeURIComponent(value); } catch (caught) { rethrowLimit(caught); return undefined; }
}

export function richPlayerContent(doc: Document, annotation: PdfDict, instance: PdfDict,
  vars: string | undefined): MediaAsset | undefined {
  const key = richSource(vars);
  const tree = asDict(doc, annotation.get('RichMediaContent'))?.get('Assets');
  if (!key || !tree) return undefined;
  const file = lookupNameTree(doc, tree, key);
  if (doc.resolve(file) === doc.resolve(instance.get('Asset'))) return undefined;
  return mediaAsset(doc, file, key);
}

export function prepareRichMedia(opts: RichMediaOptions): RichMediaOptions {
  checkChoice('type', opts.type, ['Video', 'Sound', 'Flash', '3D']);
  if (opts.activateOn !== undefined) checkChoice('activateOn', opts.activateOn, ['XA', 'PO', 'PV']);
  if (opts.deactivateOn !== undefined) checkChoice('deactivateOn', opts.deactivateOn, ['XD', 'PC', 'PI']);
  if (opts.flashVars !== undefined && typeof opts.flashVars !== 'string') throw new TypeError('invalid flashVars');
  if (opts.poster !== undefined && !(opts.poster instanceof Uint8Array))
    throw new TypeError('poster must be a Uint8Array');
  const keys = new Set<string>();
  const files = [opts, ...(opts.assets ?? [])];
  if (opts.player !== undefined) files.push(opts.player);
  for (const file of files) {
    checkMediaFile(file);
    if (keys.has(file.name)) throw new RangeError('duplicate media asset name');
    keys.add(file.name);
  }
  if (!opts.player) return opts;
  if (opts.type !== 'Video' && opts.type !== 'Sound')
    throw new RangeError('a custom player requires Video or Sound');
  const vars = opts.flashVars;
  if (vars && /(?:^|&)src=/.test(vars)) {
    if (richSource(vars) !== opts.name) throw new RangeError('player src must identify the primary media file');
    return opts;
  }
  return { ...opts, flashVars: 'src=' + encodeURIComponent(opts.name) + (vars ? '&' + vars : '') };
}

export function installRichMedia(doc: Document, annotation: PdfDict, opts: RichMediaOptions): void {
  if (Number(doc.Version) < 2) doc.catalog().set('Version', name('2.0'));
  const files = [opts, ...(opts.assets ?? [])].map((file): [PdfString, PdfRef] =>
    [byteString(file.name), mediaFileRef(doc, file)]);
  // Capture the instance reference before flatNameNode sorts the asset pairs.
  const asset = opts.player ? mediaFileRef(doc, opts.player) : files[0][1];
  if (opts.player) files.push([byteString(opts.player.name), asset]);
  const instance = new Map<string, PdfObject>([
    ['Type', name('RichMediaInstance')], ['Subtype', name(opts.player ? 'Flash' : opts.type)], ['Asset', asset],
  ]);
  if (opts.flashVars !== undefined) {
    const params = new Map<string, PdfObject>([
      ['Type', name('RichMediaParams')], ['FlashVars', byteString(opts.flashVars)],
    ]);
    if (opts.player) params.set('Binding', name('Background'));
    instance.set('Params', params);
  }
  const configuration = doc.allocObject(new Map<string, PdfObject>([
    ['Type', name('RichMediaConfiguration')], ['Subtype', name(opts.type)], ['Instances', [doc.allocObject(instance)]],
  ]));
  annotation.set('RichMediaContent', doc.allocObject(new Map<string, PdfObject>([
    ['Type', name('RichMediaContent')], ['Assets', flatNameNode(files)], ['Configurations', [configuration]],
  ])));
  annotation.set('RichMediaSettings', new Map<string, PdfObject>([
    ['Type', name('RichMediaSettings')],
    ['Activation', new Map<string, PdfObject>([['Condition', name(opts.activateOn ?? 'XA')], ['Configuration', configuration]])],
    ['Deactivation', new Map([['Condition', name(opts.deactivateOn ?? 'XD')]])],
  ]));
}
