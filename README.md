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

## Documentation

- [Development and browser testing](docs/development.md): preview scripts, isolated packed-consumer CI, regression coverage, and baseline review.
- [Theme architecture](docs/theme-architecture.md): templates, shared CSS, dependency contracts, and local styling.
- [Publishing and dependency updates](docs/publishing.md): GitHub Pages, npm releases, recovery, and automated updates.

## License

[MIT](LICENSE)
