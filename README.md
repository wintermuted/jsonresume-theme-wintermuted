# jsonresume-theme-wintermuted

Open-source JSON Resume theme extracted from the private CV repository.

## Preview

These screenshots use the bundled Alex Winter sample resume rendered with this theme.

### Summary and experience

![Alex Winter summary and experience preview](examples/screenshots/alex-winter-summary.png)

### Projects

![Alex Winter projects preview](examples/screenshots/alex-winter-projects.png)

## Install

```bash
npm install jsonresume-theme-wintermuted
```

The shared `@wintermuted/ui-theme` dependency installs automatically from a
pinned official GitHub release asset, so installation requires access to GitHub
release assets.

## Usage with resumed

```bash
resumed render resume.json -t jsonresume-theme-wintermuted -o resume.html
```

Project screenshots declared in `resume.json` are inlined automatically when
`src` points to a local image file. Relative paths resolve from the directory
where you run `resumed render`, keeping exported HTML self-contained for local
viewing, GitHub Pages, and other static hosts.

## Local preview

After cloning this repository:

```bash
npm install
npm run preview:view
```

This renders `examples/resume.sample.json`, ensures a local server is available,
and opens `http://localhost:4175/examples/preview.html`.

## Development

Every registry tarball in `package-lock.json` must resolve from
`https://registry.npmjs.org/`. The only other allowed source is
`https://github.com/wintermuted/` release downloads, such as the pinned
`@wintermuted/ui-theme` asset.

Installs through a private registry mirror can write the mirror's tarball URLs
into the lockfile. After any `npm install` or dependency change, run:

```bash
npm run lockfile:normalize
```

It rewrites registry tarball URLs to `registry.npmjs.org` and changes only
`resolved` lines, so integrity values stay the same. Never commit a lockfile
that resolves from anywhere else: **CI Build / lockfile-registry** runs
`npm run lockfile:check` and fails if any `resolved` URL uses another source.

`npm ci` needs no extra flags on a machine whose default registry is a mirror:
npm's default `replace-registry-host=npmjs` fetches `registry.npmjs.org` URLs
through the configured registry.

## Documentation

- [Development and browser testing](docs/development.md): preview scripts, isolated packed-consumer CI, regression coverage, and baseline review.
- [Theme architecture](docs/theme-architecture.md): templates, shared CSS, dependency contracts, and local styling.
- [Publishing and dependency updates](docs/publishing.md): GitHub Pages, npm releases, recovery, and automated updates.

## License

[MIT](LICENSE)
