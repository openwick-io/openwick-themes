# Theme format

A theme is one TOML file in `themes/`. It sets colours and nothing else: no CSS, fonts, URLs or code. The file name
is the theme id.

The two themes built into the app are theme files too, and both set every key, so they are the complete reference:
[`dark.toml`](https://github.com/openwick-io/openwick/blob/main/apps/app/src/theme/themes/dark.toml) and
[`light.toml`](https://github.com/openwick-io/openwick/blob/main/apps/app/src/theme/themes/light.toml).

## A minimal theme

Six colours are required. Everything else is derived from them.

```toml
format = 1

[meta]
id = "catppuccin-mocha"
name = "Catppuccin Mocha"
base = "dark"

[ui]
bg = "#1e1e2e"
surface = "#313244"
text = "#cdd6f4"
accent = "#f9e2af"
up = "#a6e3a1"
down = "#f38ba8"
```

## Colours

A value is one of `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb(r, g, b)` or `rgba(r, g, b, a)`.
Named colours, `var()`, `color-mix()` and every other CSS syntax are rejected.

## `format`

The only supported value is `1`. The app treats it as optional; this repository requires it.

## `[meta]`

"here" marks keys the app treats as optional but this repository requires.

| Key           | Required | Value                                                                          |
| ------------- | -------- | ------------------------------------------------------------------------------ |
| `id`          | yes      | Lower-case letters, digits and `-`, at most 48 characters. Also the file name. |
| `name`        | yes      | Shown in the app, at most 48 characters.                                       |
| `base`        | yes      | `"dark"` or `"light"`: sets shadows, native controls and derived defaults.     |
| `version`     | here     | Semantic version, e.g. `"1.0.0"`.                                              |
| `author`      | here     | At most 64 characters.                                                         |
| `license`     | here     | SPDX identifier, e.g. `"MIT"`.                                                 |
| `description` | here     | At most 200 characters.                                                        |

## `[ui]`

Each key is the CSS custom property of the same name (`bg-2` is `--bg-2`). `bg`, `surface`, `text`,
`up` and `down` must be opaque.

| Key                          | Used for                                | Default when missing                 |
| ---------------------------- | --------------------------------------- | ------------------------------------ |
| `bg`                         | App background                          | required                             |
| `surface`                    | Panels, dialogs, the chart              | required                             |
| `text`                       | Primary text                            | required                             |
| `accent`                     | Buttons, selection, focus               | required                             |
| `up`, `down`                 | Rising and falling prices, buy and sell | required                             |
| `bg-2`                       | Recessed background                     | between `bg` and `surface`           |
| `surface-2`, `surface-3`     | Raised surfaces, hover                  | `surface` tinted towards `text`      |
| `line`, `line-2`, `line-3`   | Hairlines, from faint to strong         | `text` at low alpha                  |
| `text-2`, `muted`, `faint`   | Secondary, tertiary and disabled text   | `text` blended towards `bg`          |
| `accent-ink`                 | Text on an `accent` fill                | ink or white, whichever reads better |
| `accent-text`                | Accent used as a text colour            | `accent`                             |
| `accent-soft`, `accent-line` | Accent tint and accent border           | `accent` at low alpha                |
| `up-soft`, `down-soft`       | Tints behind gains and losses           | `up` / `down` at low alpha           |
| `info`, `info-soft`          | Links, informational badges             | the base theme's blue                |
| `neutral`, `neutral-soft`    | Close signals, neutral badges           | the base theme's violet              |
| `warn`                       | Warnings                                | `accent-text`                        |
| `overlay`                    | Backdrop behind dialogs                 | darkened `bg` at alpha               |
| `header-bg`                  | Translucent top bar                     | `bg` at alpha                        |
| `grid-line`                  | Background graticule                    | `text` at low alpha                  |
| `tip-bg`, `tip-fg`           | Tooltips                                | `text` and `bg` (inverted)           |
| `on-danger`                  | Text on a `down` fill                   | white                                |
| `logo-flame`                 | The flame in the logo                   | `accent`                             |

## `[chart]`

Optional. The canvas chart's palette; every key falls back to a `[ui]` colour.

| Key                                     | Default when missing          |
| --------------------------------------- | ----------------------------- |
| `background`                            | `surface`                     |
| `text`, `text-muted`                    | `text-2`, `muted`             |
| `grid`                                  | `grid-line`                   |
| `axis-border`, `pane-separator`         | `line`, `line-2`              |
| `up`, `down`                            | `up`, `down`                  |
| `volume-up`, `volume-down`              | chart `up` / `down` at alpha  |
| `line`                                  | `info`                        |
| `area-top`, `area-bottom`               | chart `line` at alpha         |
| `accent`, `on-accent`                   | `accent`, `accent-ink`        |
| `crosshair`                             | `text` at alpha               |
| `crosshair-label`, `on-crosshair-label` | a raised surface and its text |
| `selection`                             | chart `accent`                |
| `buy`, `sell`, `close`                  | chart `up`, `down`, `neutral` |
| `tooltip-bg`, `tooltip-text`            | `surface-2` at alpha, `text`  |

## `[syntax]`

Optional. Highlighting in the script editor.

| Key        | Default when missing  |
| ---------- | --------------------- |
| `keyword`  | `neutral`             |
| `function` | `info`                |
| `string`   | `up`                  |
| `number`   | `accent-text`         |
| `builtin`  | the base theme's cyan |

## Validation

The app rejects a file that is not valid TOML, is larger than 32 KiB, misses a required key or holds a value that is
not a colour. Unknown keys only produce a warning there, so a theme written for a newer app still loads.

This repository is stricter. `node tools/build.mjs` also requires:

- `format = 1`, and only the sections and keys listed above;
- plain TOML: comments, `[section]` headers and `key = "value"` lines, nothing else;
- `meta.id` equal to the file name, and not `dark` or `light`;
- `version`, `author`, `license` and `description` in `[meta]`;
- a contrast of at least 4.5:1 between `text` and `bg`;
- a `base` that matches the background: `"light"` for a light `bg`, `"dark"` for a dark one.

It warns when `up`, `down` or `accent` has less than 2:1 contrast on `surface`.
