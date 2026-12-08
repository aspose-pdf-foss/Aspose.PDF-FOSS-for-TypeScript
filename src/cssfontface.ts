/** Parse static @font-face descriptors from stylesheet component values. */

import { parseDeclarationsFromValues } from './cssparse.js';
import type { CssAtRule, CssValue } from './cssparse.js';
import { cssWideOf, keywordOf, trimWs } from './cssvalue.js';

export interface CssFontSource {
  kind: 'url' | 'local';
  value: string;
}

export interface CssFontFace {
  family: string;
  weight: number;
  style: 'normal' | 'italic' | 'oblique';
  sources: CssFontSource[];
}

type Report = (
  descriptor: string | null, value: CssValue[], reason: 'unparsable-value' | 'unknown-property',
) => void;

// Match the formats accepted by the sfnt loader. The loader still inspects
// the bytes because a CSS format hint may be missing or wrong.
const SUPPORTED_FORMATS = new Set(['collection', 'opentype', 'truetype', 'woff', 'woff2']);

// Computed font-family values do not keep the quoted/unquoted distinction.
// Reserve these aliases so a stylesheet face cannot replace a generic fallback.
const GENERIC_FAMILIES = new Set([
  'serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui',
  'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded', 'emoji', 'math', 'fangsong',
]);

function nameOf(values: CssValue[]): string | undefined {
  const tokens = values.filter((x) => x.kind !== 'whitespace');
  const first = tokens[0];
  if (tokens.length === 1 && first?.kind === 'string') {
    return first.value.trim() ? first.value : undefined;
  }
  const keyword = keywordOf(tokens);
  if (keyword === 'default' || keyword === 'revert-layer' || cssWideOf(tokens) !== undefined) {
    return undefined;
  }
  const parts: string[] = [];
  for (const token of tokens) {
    if (token.kind !== 'ident') return undefined;
    parts.push(token.value);
  }
  return parts.join(' ') || undefined;
}

function weightOf(values: CssValue[]): number | undefined {
  const tokens = trimWs(values);
  const first = tokens[0];
  if (tokens.length === 1 && first?.kind === 'number') {
    return first.value >= 1 && first.value <= 1000 ? first.value : undefined;
  }
  const keyword = keywordOf(tokens);
  if (keyword === 'normal') return 400;
  if (keyword === 'bold') return 700;
  return undefined;
}

function argsOf(value: CssValue | undefined, name: string): CssValue[] | undefined {
  if (value?.kind === 'function' && 'args' in value && value.name.toLowerCase() === name) {
    return value.args;
  }
  return undefined;
}

function formatSupported(hint: CssValue): boolean {
  const args = argsOf(hint, 'format');
  if (args === undefined) return false;
  const [format, ...extra] = trimWs(args);
  return extra.length === 0 && (format?.kind === 'ident' || format?.kind === 'string') &&
    SUPPORTED_FORMATS.has(format.value.toLowerCase());
}

function sourceOf(tokens: CssValue[]): CssFontSource | undefined {
  const [first, hint, ...extra] = tokens;
  const local = argsOf(first, 'local');
  if (local !== undefined) {
    const value = nameOf(local);
    return value !== undefined && hint === undefined ? { kind: 'local', value } : undefined;
  }
  if (extra.length !== 0 || (hint !== undefined && !formatSupported(hint))) return undefined;
  if (first?.kind === 'url' && first.value.trim()) return { kind: 'url', value: first.value };
  const url = argsOf(first, 'url');
  if (url === undefined) return undefined;
  const [value, ...rest] = trimWs(url);
  if (value?.kind === 'string' && value.value.trim() && rest.length === 0) {
    return { kind: 'url', value: value.value };
  }
  return undefined;
}

function sourcesOf(values: CssValue[]): CssFontSource[] {
  const sources: CssFontSource[] = [];
  let item: CssValue[] = [];
  const add = (): void => {
    const source = sourceOf(item);
    if (source !== undefined) sources.push(source);
    item = [];
  };
  for (const value of values) {
    if (value.kind === 'comma') add();
    else if (value.kind !== 'whitespace') item.push(value);
  }
  add();
  return sources;
}

export function parseFontFace(rule: CssAtRule, report: Report): CssFontFace | undefined {
  if (rule.block === null || trimWs(rule.prelude).length !== 0) {
    report(null, rule.prelude, 'unparsable-value');
    return undefined;
  }

  // An unusable descriptor leaves any earlier usable value in place.
  // Distinguish an absent descriptor (undefined) from an unsupported one
  // (null) so a requested range or angle never advertises the default face.
  let family: string | null | undefined;
  let sources: CssFontSource[] | null | undefined;
  let weight: number | null | undefined;
  let style: CssFontFace['style'] | null | undefined;
  for (const d of parseDeclarationsFromValues(rule.block)) {
    if (d.kind !== 'declaration') {
      report(null, [], 'unparsable-value');
      continue;
    }
    const name = d.name.toLowerCase();
    // !important has no meaning in a font face and invalidates the descriptor.
    const values = d.important ? [] : d.value;
    switch (name) {
      case 'font-family': {
        const parsed = nameOf(values);
        if (parsed !== undefined && !GENERIC_FAMILIES.has(parsed.toLowerCase())) {
          family = parsed;
          continue;
        }
        family ??= null;
        break;
      }
      case 'src': {
        const parsed = sourcesOf(values);
        if (parsed.length !== 0) { sources = parsed; continue; }
        sources ??= null;
        break;
      }
      case 'font-weight': {
        const parsed = weightOf(values);
        if (parsed !== undefined) { weight = parsed; continue; }
        weight ??= null;
        break;
      }
      case 'font-style': {
        const parsed = keywordOf(values);
        if (parsed === 'normal' || parsed === 'italic' || parsed === 'oblique') {
          style = parsed;
          continue;
        }
        style ??= null;
        break;
      }
      default:
        report(name, d.value, 'unknown-property');
        continue;
    }
    report(name, d.value, 'unparsable-value');
  }

  if (family === undefined) report('font-family', [], 'unparsable-value');
  if (sources === undefined) report('src', [], 'unparsable-value');
  if (!family || !sources || weight === null || style === null) return undefined;
  return { family, sources, weight: weight ?? 400, style: style ?? 'normal' };
}
