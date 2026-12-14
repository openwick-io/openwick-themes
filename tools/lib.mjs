// Shared by the tools: reading and validating theme files. No dependencies.
// The rules mirror the Openwick app's parser (apps/app/src/theme/format.ts in openwick-io/openwick).
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const ROOT = new URL('..', import.meta.url).pathname;
export const MAX_BYTES = 32 * 1024;
/** Ids the app ships itself. */
export const RESERVED_IDS = ['dark', 'light'];

export const UI_KEYS = ['bg', 'bg-2', 'surface', 'surface-2', 'surface-3', 'line', 'line-2', 'line-3', 'text',
  'text-2', 'muted', 'faint', 'accent', 'accent-ink', 'accent-text', 'accent-soft', 'accent-line', 'up', 'up-soft',
  'down', 'down-soft', 'info', 'info-soft', 'neutral', 'neutral-soft', 'warn', 'overlay', 'header-bg', 'grid-line',
  'tip-bg', 'tip-fg', 'on-danger', 'logo-flame'];
export const REQUIRED_UI_KEYS = ['bg', 'surface', 'text', 'accent', 'up', 'down'];
export const CHART_KEYS = ['background', 'text', 'text-muted', 'grid', 'axis-border', 'pane-separator', 'up', 'down',
  'volume-up', 'volume-down', 'line', 'area-top', 'area-bottom', 'accent', 'on-accent', 'crosshair',
  'crosshair-label', 'on-crosshair-label', 'selection', 'buy', 'sell', 'close', 'tooltip-bg', 'tooltip-text'];
export const SYNTAX_KEYS = ['keyword', 'function', 'string', 'number', 'builtin'];
const META_KEYS = ['id', 'name', 'base', 'version', 'author', 'license', 'description'];
const SECTIONS = { meta: META_KEYS, ui: UI_KEYS, chart: CHART_KEYS, syntax: SYNTAX_KEYS };

const HEX = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FUNC = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*(0|1|0?\.\d{1,4}|1\.0{1,4})\s*)?\)$/i;

/** A colour as [r, g, b, a], or null when the string is not one of the allowed syntaxes. */
export function parseColor(input) {
  const s = String(input).trim();
  const hex = HEX.exec(s);
  if (hex) {
    let h = hex[1];
    if (h.length <= 4) h = [...h].map((c) => c + c).join('');
    const n = (i) => parseInt(h.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
  }
  const fn = FUNC.exec(s);
  if (!fn) return null;
  const rgb = [Number(fn[1]), Number(fn[2]), Number(fn[3])];
  return rgb.some((v) => v > 255) ? null : [...rgb, fn[4] === undefined ? 1 : Number(fn[4])];
}

export const toHex = ([r, g, b]) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t).concat(1);

function luminance(c) {
  const lin = (v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
}
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * The TOML subset theme files in this repository use: comments, `[section]` headers and
 * `key = "string"` / `key = integer` lines. Anything else is an error, which keeps themes plain.
 */
export function parseToml(src) {
  const doc = {};
  let table = doc;
  src.split(/\r?\n/).forEach((raw, i) => {
    const fail = (m) => { throw new Error(`line ${i + 1}: ${m}`); };
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const header = /^\[([a-z]+)\]\s*(#.*)?$/.exec(line);
    if (header) {
      if (header[1] in doc) fail(`[${header[1]}] appears twice`);
      table = doc[header[1]] = {};
      return;
    }
    const kv = /^([a-z0-9-]+)\s*=\s*(?:"([^"\\]*)"|(\d+))\s*(#.*)?$/.exec(line);
    if (!kv) fail('expected `key = "value"`, `key = 1` or `[section]`');
    if (kv[1] in table) fail(`"${kv[1]}" appears twice`);
    table[kv[1]] = kv[2] !== undefined ? kv[2] : Number(kv[3]);
  });
  return doc;
}

/** Reads and validates one theme file. Returns `{ theme, problems, warnings, sha256, bytes }`. */
export function readTheme(path) {
  const src = readFileSync(path, 'utf8');
  const file = path.split('/').pop();
  const bytes = Buffer.byteLength(src);
  const out = { theme: null, problems: [], warnings: [], sha256: createHash('sha256').update(src).digest('hex'), bytes };
  const bad = (m) => out.problems.push(m);
  if (bytes > MAX_BYTES) bad('larger than 32 KiB');
  let doc;
  try {
    doc = parseToml(src);
  } catch (e) {
    bad(e.message);
    return out;
  }

  if (doc.format !== 1) bad('the first line must be `format = 1`');
  for (const k of Object.keys(doc)) if (k !== 'format' && !(k in SECTIONS)) bad(`unknown section or key "${k}"`);
  for (const [name, keys] of Object.entries(SECTIONS)) {
    const sec = doc[name];
    if (sec === undefined) {
      if (name === 'meta' || name === 'ui') bad(`missing [${name}] section`);
      continue;
    }
    if (typeof sec !== 'object') { bad(`[${name}] must be a section`); continue; }
    for (const [k, v] of Object.entries(sec)) {
      if (!keys.includes(k)) bad(`unknown key "${name}.${k}"`);
      else if (typeof v !== 'string') bad(`${name}.${k} must be a string`);
      else if (name !== 'meta' && !parseColor(v)) bad(`${name}.${k} is not a colour (use #rrggbb, #rrggbbaa or rgba(r, g, b, a))`);
    }
  }
  const meta = doc.meta ?? {};
  const ui = doc.ui ?? {};
  const id = file.replace(/\.toml$/, '');
  if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(id)) bad('the file name must be lowercase-kebab-case');
  if (RESERVED_IDS.includes(id)) bad(`"${id}" is reserved for the app's built-in theme`);
  if (meta.id !== id) bad(`meta.id must be "${id}" (the file name)`);
  for (const k of ['name', 'version', 'author', 'license', 'description'])
    if (typeof meta[k] !== 'string' || !meta[k].trim()) bad(`meta.${k} is required`);
  if (typeof meta.name === 'string' && meta.name.length > 48) bad('meta.name is longer than 48 characters');
  if (typeof meta.author === 'string' && meta.author.length > 64) bad('meta.author is longer than 64 characters');
  if (typeof meta.description === 'string' && meta.description.length > 200) bad('meta.description is longer than 200 characters');
  if (typeof meta.version === 'string' && !/^\d+\.\d+\.\d+$/.test(meta.version)) bad('meta.version must be semver like 1.0.0');
  if (meta.base !== 'dark' && meta.base !== 'light') bad('meta.base must be "dark" or "light"');
  for (const k of REQUIRED_UI_KEYS) {
    const c = typeof ui[k] === 'string' ? parseColor(ui[k]) : null;
    if (ui[k] === undefined) bad(`ui.${k} is required`);
    else if (c && c[3] < 1 && k !== 'accent') bad(`ui.${k} must be opaque`);
  }
  if (out.problems.length) return out;

  const [bg, text] = [parseColor(ui.bg), parseColor(ui.text)];
  const ratio = contrast(text, bg);
  if (ratio < 4.5) bad(`text on bg has a contrast of ${ratio.toFixed(1)}:1; at least 4.5:1 is required`);
  const light = luminance(bg) > 0.4;
  if (light !== (meta.base === 'light')) bad(`meta.base is "${meta.base}" but bg is a ${light ? 'light' : 'dark'} colour`);
  for (const k of ['up', 'down', 'accent']) {
    const r = contrast(parseColor(ui[k]), parseColor(ui.surface));
    if (r < 2) out.warnings.push(`ui.${k} has a contrast of only ${r.toFixed(1)}:1 on surface`);
  }
  out.theme = { id, meta, ui, chart: doc.chart ?? {}, syntax: doc.syntax ?? {} };
  return out;
}

/** Every theme file, sorted by id. */
export function themeFiles() {
  return readdirSync(join(ROOT, 'themes')).filter((f) => f.endsWith('.toml')).sort().map((f) => join(ROOT, 'themes', f));
}
