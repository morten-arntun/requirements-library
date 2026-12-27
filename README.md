# Requirements Library

A local-first web app for writing, revising and packaging requirements. Everything runs in the browser: data is stored in IndexedDB and moved in and out as validated JSON files (backup, sharing, per-subject, package and manifest). There is no server, login or network access at runtime; the app is a static site hosted on GitHub Pages under a strict Content Security Policy.

Built with Vite, React, TypeScript, Tailwind CSS, Dexie and Ajv (precompiled validators, no `eval`).

## Real Data Does Not Belong Here

This repository is public. Never commit real requirement data (backups, exports, per-subject files) to it. Real data belongs in the private `requirements-data` repository; see [docs/data-repo-ci.md](docs/data-repo-ci.md) for how that repository validates its files against the schemas here. Test fixtures in `tests/fixtures/` contain made-up data only.

## Development

Requires Node.js LTS.

```bash
npm ci
npm run dev          # dev server
npm test             # generate types/validators, run Vitest unit tests
npx tsc -b           # type-check (run npm run generate first)
npx oxlint           # lint
npm run build        # production build into dist/
npm run test:e2e     # Playwright smoke test against the built app
                     # (first time: npx playwright install chromium)
npm run validate:files -- <paths or globs>   # validate exchange JSON files
```

`npm run generate` (run automatically before dev, build and test) writes TypeScript types, precompiled Ajv validators and the config module from `schemas/` and `config.md`. The generated files are not committed.

CI (`.github/workflows/ci.yml`) runs all checks on every push and pull request. Pushes to `main` deploy `dist/` to GitHub Pages (`.github/workflows/pages.yml`).

## Specification

The master specification is in [docs/](docs/README.md): goals and principles (`spec.md`), data model and JSON Schemas (`data-model.md`, `schemas/`), workflow, export, UI, technical decisions and acceptance criteria.

## Configuration

[config.md](config.md) holds the app settings (import limits, requirement text lengths, default and available UI languages) in a JSON block. The block is read and validated against `schemas/config.schema.json` at build time, and the build fails if it is invalid. To change a setting, edit the value in `config.md`, commit, and let the Pages workflow rebuild and redeploy; there is no runtime configuration.
