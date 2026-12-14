#!/usr/bin/env node
// Converts an editor colour scheme into an Openwick theme file, printed to stdout.
//   node tools/convert.mjs scheme.yaml > themes/my-theme.toml      base16 scheme (YAML or JSON)
//   node tools/convert.mjs vscode-theme.json > themes/my-theme.toml  VS Code colour theme
// The result is a starting point: check it in the app and adjust it by hand.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { contrast, mix, parseColor, toHex } from './lib.mjs';

const hex = (v) => {
  const c = typeof v === 'string' ? parseColor(v.startsWith('#') ? v : '#' + v) : null;
  return c ? toHex(c) : null; // alpha is dropped: editor themes use it for overlays
};

/** base16: `base00` .. `base0F` as YAML (`base00: "181818"`) or JSON. */
function fromBase16(src) {
  const b = {};
  for (const m of src.matchAll(/["']?(base0[0-9A-Fa-f])["']?\s*:\s*["']?#?([0-9a-fA-F]{6})\b/g))
    b[m[1].toLowerCase().replace(/base0(.)/, (_, d) => 'base0' + d.toUpperCase())] = '#' + m[2].toLowerCase();
  if (Object.keys(b).length < 16) return null;
  const name = /["']?(?:scheme|name)["']?\s*:\s*["']([^"']+)["']/.exec(src)?.[1];
  return {
    name,
    ui: {
      bg: b.base00, surface: b.base01, 'surface-2': b.base02, 'surface-3': b.base03, text: b.base05,
      'text-2': b.base04, accent: b.base0D, up: b.base0B, down: b.base08, info: b.base0C, neutral: b.base0E,
      warn: b.base09,
    },
    syntax: { keyword: b.base0E, function: b.base0D, string: b.base0B, number: b.base09, builtin: b.base0C },
  };
}

/** VS Code: `{ "name", "type", "colors": { "editor.background": ... } }`, comments allowed. */
function fromVsCode(src) {
  let doc;
  try {
    // strip // and /* */ comments and trailing commas outside strings
    const plain = src.replace(/("(?:[^"\\]|\\.)*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m, str) => str ?? '')
      .replace(/,(\s*[}\]])/g, '$1');
    doc = JSON.parse(plain);
  } catch {
    return null;
  }
  const c = doc?.colors;
  if (!c || typeof c !== 'object') return null;
  const pick = (...keys) => keys.map((k) => hex(c[k])).find(Boolean);
  const scope = (...names) => {
    for (const t of doc.tokenColors ?? []) {
      const scopes = [].concat(t.scope ?? []).flatMap((s) => String(s).split(',')).map((s) => s.trim());
      if (scopes.some((s) => names.includes(s)) && hex(t.settings?.foreground)) return hex(t.settings.foreground);
    }
    return undefined;
  };
  const ui = {
    bg: pick('sideBar.background', 'activityBar.background', 'editor.background'),
    surface: pick('editor.background'),
    'surface-2': pick('editor.lineHighlightBackground', 'input.background', 'list.hoverBackground'),
    text: pick('editor.foreground', 'foreground'),
    'text-2': pick('sideBar.foreground', 'descriptionForeground'),
    muted: pick('editorLineNumber.foreground', 'tab.inactiveForeground'),
    accent: pick('button.background', 'focusBorder', 'activityBarBadge.background'),
    'accent-ink': pick('button.foreground'),
    up: pick('terminal.ansiGreen', 'gitDecoration.addedResourceForeground', 'editorGutter.addedBackground'),
    down: pick('terminal.ansiRed', 'errorForeground', 'editorError.foreground'),
    info: pick('terminal.ansiBlue', 'textLink.foreground'),
    neutral: pick('terminal.ansiMagenta'),
    warn: pick('terminal.ansiYellow', 'editorWarning.foreground'),
  };
  const syntax = {
    keyword: scope('keyword', 'keyword.control', 'storage.type', 'storage'),
    function: scope('entity.name.function', 'support.function', 'meta.function-call'),
    string: scope('string', 'string.quoted'),
    number: scope('constant.numeric', 'constant'),
    builtin: scope('support.function', 'support.type', 'support.class', 'support'),
  };
  return { name: doc.name, ui, syntax };
}

/** Converts a scheme's text into theme TOML. Throws when it is neither format or lacks a required colour. */
export function convert(src, fileName = 'theme') {
  const found = fromBase16(src) ?? fromVsCode(src);
  if (!found) throw new Error('not a base16 scheme or a VS Code colour theme');
  const { ui, syntax } = found;
  const missing = ['bg', 'surface', 'text', 'accent', 'up', 'down'].filter((k) => !ui[k]);
  if (missing.length) throw new Error(`the scheme has no colour for: ${missing.join(', ')}`);

  const [bg, surface, text] = [ui.bg, ui.surface, ui.text].map(parseColor);
  const light = contrast(bg, [0, 0, 0, 1]) > contrast(bg, [255, 255, 255, 1]);
  // Openwick puts panels (surface) on a slightly recessed background, never the other way round.
  if (toHex(bg) === toHex(surface)) ui.bg = toHex(mix(surface, [0, 0, 0, 1], light ? 0.04 : 0.18));
  if (contrast(text, parseColor(ui.bg)) < 4.5) ui.text = light ? '#000000' : '#ffffff';

  const name = (found.name ?? basename(fileName).replace(/\.[^.]+$/, '')).trim().slice(0, 48);
  const id = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'theme';
  const section = (title, obj) => {
    const lines = Object.entries(obj).filter(([, v]) => v).map(([k, v]) => `${k} = "${v}"`);
    return lines.length ? `\n[${title}]\n${lines.join('\n')}\n` : '';
  };
  return `# ${name} for Openwick.\n# Palette: ${name} (add the source and its license here).\nformat = 1\n` +
    section('meta', {
      id, name: name.replace(/"/g, ''), base: light ? 'light' : 'dark', version: '1.0.0', author: 'your-name',
      license: 'MIT', description: `${name.replace(/"/g, '')}, converted from an editor theme.`,
    }) + section('ui', ui) + section('syntax', syntax);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = process.argv[2];
  if (!file) {
    console.error('usage: node tools/convert.mjs <base16.yaml | vscode-theme.json>');
    process.exit(2);
  }
  try {
    process.stdout.write(convert(readFileSync(file, 'utf8'), file));
  } catch (e) {
    console.error(`${file}: ${e.message}`);
    process.exit(1);
  }
}
