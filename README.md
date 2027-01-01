# Requirements Library

A local-first web app for writing, revising and packaging requirements. Everything runs in the browser: data is stored in IndexedDB and moved in and out as validated JSON files (backup, sharing, per-subject, package and manifest). There is no server, login or network access at runtime; the app is a static site hosted on GitHub Pages under a strict Content Security Policy, and can also be self-hosted with Docker (see below).

Built with Vite, React, TypeScript, Tailwind CSS, Dexie and Ajv (precompiled validators, no `eval`).

## Real Data Does Not Belong Here

This repository is public. Never commit real requirement data (backups, exports, per-subject files) to it. Real data belongs in the private `requirements-data` repository; see [docs/data-repo-ci.md](docs/data-repo-ci.md) for how that repository validates its files against the schemas here. Test fixtures in `tests/fixtures/` contain made-up data only.

## Using the App

- The app opens in Norwegian (Bokmål). Switch to English with the "Språk" selector in the header; the choice is remembered in this browser and does not change your data or exports.
- On first run, create your library on the Bibliotek (Library) page and enter your name and title under Innstillinger (Settings) (the author is free text, stored only in this browser).
- Your data lives only in this browser's IndexedDB, on this PC and in this browser profile. Nothing is sent to a server. Clearing site data, IT policy or the browser itself can delete it, and it is not a backup.
- Export a complete backup regularly (Import/eksport → "Eksporter komplett sikkerhetskopi"). The header shows when you last exported and warns about unexported changes. Keep backups in the private data repository or another safe place, never in this repository.
- To restore or move to another PC, open Import/eksport and import a backup file. The app validates the file, shows a preview of what will be added or changed and asks for confirmation. A file that is invalid or conflicts with published history is rejected as a whole and nothing is changed.
- "Eksporter for deling" (Export for sharing) can remove author names and source references; it does not count as a backup.
- Prosjekter (Projects): create a project, take one or more published requirement packages into use («Ta i bruk») and the exact versions are frozen as baseline 1. When the library changes later, the project shows «Endringer i biblioteket»; start a change review, decide each item with Godta, Avvis or Avvik (always with a comment) and publish the next baseline. «Eksporter prosjektfil» downloads a read-only file with the baseline and the requirement versions it uses; «Åpne prosjektfil» shows such a file without changing the library and warns «Endret utenfor appen» if its content hash no longer matches.

## Self-hosting with Docker

Requirements stay in each browser; the container only serves the static app. Details: [docs/docker.md](docs/docker.md).

Run the latest release:

```sh
docker run -d --name kravbibliotek --restart unless-stopped -p 8080:8080 \
  --read-only --tmpfs /tmp ghcr.io/morten-arntun/requirements-library:latest
```

Open http://localhost:8080.

With Compose (copy `docker-compose.yml`, optionally set `KRAV_VERSION=0.4.0` and `KRAV_PORT` in `.env`):

```sh
docker compose up -d
```

HTTPS for other machines (needed for the linked library file outside `localhost`): copy `docker/Caddyfile.https`, set `SITE_ADDRESS` (a public DNS name for Let's Encrypt, or a LAN name with `tls internal`), then:

```sh
SITE_ADDRESS=krav.example.no docker compose --profile https up -d
```

Update:

```sh
docker compose pull && docker compose up -d
```

Notes:

- Each address (GitHub Pages, localhost, your own name) has its own browser storage. Move a library with backup export and import, or use the same linked library file.
- Build locally instead: `docker build -t kravbibliotek .` (Podman works too).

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

CI (`.github/workflows/ci.yml`) runs all checks on every pull request and on `main`, and requires a changeset in each PR. Pushes to `main` deploy `dist/` to GitHub Pages (`.github/workflows/pages.yml`). Versions and releases are managed with Changesets; see [docs/releases.md](docs/releases.md). Release notes are in [CHANGELOG.md](CHANGELOG.md).

**Testing a PR:** `npm run pr:try -- <n>` builds the PR locally in its own folder and port; `npm run pr:rm -- <n>` removes it. See [docs/pr-previews.md](docs/pr-previews.md).

## Specification

The master specification is in [docs/](docs/README.md): goals and principles (`spec.md`), data model (`data-model.md`), file formats and migration (`file-formats.md`, `schemas/`), workflow, export, UI, technical decisions and acceptance criteria. Agents start with [AGENTS.md](AGENTS.md).

## Configuration

[config.md](config.md) holds the app settings (import limits, requirement text lengths, default and available UI languages) in a JSON block. The block is read and validated against `schemas/config.schema.json` at build time, and the build fails if it is invalid. To change a setting, edit the value in `config.md`, commit, and let the Pages workflow rebuild and redeploy; there is no runtime configuration.
