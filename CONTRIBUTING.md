# Contributing

New themes, and fixes to existing ones, are welcome.

1. Fork the repository and add `themes/<id>.toml` (lowercase-kebab-case; the file name is the theme id and must
   equal `meta.id`). Follow [docs/THEME-FORMAT.md](docs/THEME-FORMAT.md). `dark` and `light` are reserved for the
   themes built into the app.
2. Try it in the Openwick app: **Settings**, **Appearance**, **Import theme**. Look at a chart with volume, a
   dialog, the script editor and the watchlist.
3. Bump `version` in `[meta]` when you change an existing theme.
4. Run `node tools/build.mjs` and commit the regenerated `index.json`, `previews/` and README table together with
   your theme.
5. Open a pull request. CI runs `node tools/build.mjs --check`. A maintainer reviews every theme before it is merged.

A theme must pass the checks in the build: valid keys, colour values only, `text` on `bg` with a contrast of at
least 4.5:1, and a `base` that matches the background. The build also warns when `up`, `down` or `accent` is hard
to see on `surface`.

When a theme ports an existing palette, name the palette, its source and its license in a comment at the top of the
file. The `license` in `[meta]` must be an OSI-approved license that the palette's license allows. By contributing
you agree that your contribution is licensed under the license in its `[meta]` (MIT or Apache-2.0 recommended).

See [docs/INDEX.md](docs/INDEX.md) for how the index works.
