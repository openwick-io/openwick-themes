// node --test tools/tools.test.mjs
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { convert } from './convert.mjs';
import { parseColor, parseToml, readTheme, themeFiles } from './lib.mjs';

const dir = mkdtempSync(join(tmpdir(), 'openwick-themes-'));
const check = (name, src) => {
  const path = join(dir, name);
  writeFileSync(path, src);
  return readTheme(path);
};

const GOOD = `format = 1
[meta]
id = "mini"
name = "Mini"
base = "dark"
version = "1.0.0"
author = "someone"
license = "MIT"
description = "A test theme."
[ui]
bg = "#1e1e2e"
surface = "#313244"
text = "#cdd6f4"
accent = "#f9e2af"
up = "#a6e3a1"
down = "#f38ba8"
`;

test('every theme in the repository is valid', () => {
  const files = themeFiles();
  assert.ok(files.length > 0);
  for (const f of files) assert.deepEqual(readTheme(f).problems, [], f);
});

test('a minimal theme is valid', () => {
  const r = check('mini.toml', GOOD);
  assert.deepEqual(r.problems, []);
  assert.equal(r.theme.id, 'mini');
});

test('colours: only hex and rgb()/rgba()', () => {
  for (const ok of ['#fff', '#FFFFFF', '#11223344', 'rgb(1, 2, 3)', 'rgba(1,2,3,0.5)']) assert.ok(parseColor(ok), ok);
  for (const bad of ['red', 'var(--bg)', 'url(x)', '#12345', 'rgb(300,0,0)', 'rgba(0,0,0,2)', '#fff;x']) assert.equal(parseColor(bad), null, bad);
});

test('TOML: only the plain subset', () => {
  assert.deepEqual(parseToml('# c\nformat = 1\n[ui]\nbg = "#000" # c\n'), { format: 1, ui: { bg: '#000' } });
  for (const bad of ['a = [1]', 'a = true', 'a.b = "x"', "a = 'x'", '[a.b]', 'a = "x"\na = "y"', '[ui]\n[ui]'])
    assert.throws(() => parseToml(bad), /line \d/, bad);
});

test('problems are reported', () => {
  const has = (src, re, name = 'mini.toml') => assert.match(check(name, src).problems.join('\n'), re);
  has(GOOD.replace('format = 1\n', ''), /format = 1/);
  has(GOOD.replace('"mini"', '"other"'), /meta.id must be "mini"/);
  has(GOOD.replace('"mini"', '"dark"'), /reserved/, 'dark.toml');
  has(GOOD.replace('up = "#a6e3a1"\n', ''), /ui.up is required/);
  has(GOOD.replace('"#a6e3a1"', '"green"'), /ui.up is not a colour/);
  has(GOOD + 'glow = "#fff"\n', /unknown key "ui.glow"/);
  has(GOOD.replace('"#cdd6f4"', '"#45475a"'), /contrast/);
  has(GOOD.replace('base = "dark"', 'base = "light"'), /bg is a dark colour/);
  has(GOOD.replace('license = "MIT"\n', ''), /meta.license is required/);
});

test('convert: base16', () => {
  const scheme = 'scheme: "Demo Dark"\n' + ['181818', '282828', '383838', '585858', 'b8b8b8', 'd8d8d8', 'e8e8e8',
    'f8f8f8', 'ab4642', 'dc9656', 'f7ca88', 'a1b56c', '86c1b9', '7cafc2', 'ba8baf', 'a16946']
    .map((h, i) => `base0${i.toString(16).toUpperCase()}: "${h}"`).join('\n');
  const toml = convert(scheme);
  assert.match(toml, /id = "demo-dark"/);
  assert.match(toml, /up = "#a1b56c"/);
  assert.deepEqual(check('demo-dark.toml', toml).problems, []);
});

test('convert: VS Code theme with comments', () => {
  const toml = convert(`{
    // a comment
    "name": "Paper",
    "colors": {
      "editor.background": "#ffffff", "editor.foreground": "#222222", "button.background": "#0066cc",
      "terminal.ansiGreen": "#118833", "terminal.ansiRed": "#cc2222", /* trailing comma next */
    },
    "tokenColors": [{ "scope": ["keyword", "storage"], "settings": { "foreground": "#aa00aa" } }],
  }`);
  assert.match(toml, /base = "light"/);
  assert.match(toml, /keyword = "#aa00aa"/);
  assert.deepEqual(check('paper.toml', toml).problems, []);
});

test('convert: rejects other input', () => {
  assert.throws(() => convert('hello'), /not a base16/);
  assert.throws(() => convert('{"colors": {"editor.background": "#000000"}}'), /no colour for/);
});
