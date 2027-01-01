# Kravbibliotek (Requirements Library)

**[Open the app](https://morten-arntun.github.io/requirements-library/)** · Beta · [Release notes](CHANGELOG.md) · [Report a problem](https://github.com/morten-arntun/requirements-library/issues)

A local-first web app for writing, reviewing and packaging requirements, made for building automation. Everything runs in your browser: no server, no login, no tracking.

![The library with demo data](docs/images/library.png)

> **Beta.** Export a complete backup often (Import/eksport → «Eksporter komplett sikkerhetskopi»). The file format may still change; older backups are migrated on import.

## Get Started

1. Open the app. It starts in Norwegian; switch to English with «Språk» at the top.
2. On the empty library page, pick one:
   - **Start with your own requirements:** enter a library name, an ID prefix (e.g. `NFK`) and your name, then add subject areas and requirements.
   - **Try demo mode:** «Last inn demobibliotek» opens a demo library in separate storage. Leave it from the banner; your real library is never touched.
   - **Import a file or URL:** a backup, a shared file or a requirement package from someone else.
3. New and changed requirements are drafts. Approve them in «Gjennomgang», collect them in «Kravpakker», and take packages into use in «Prosjekter».

Answers to common questions are under Innstillinger → «Hjelp». What is stored, and where, is under «Personvern og lagring».

## Your Data

- Data lives only in this browser (IndexedDB), on this PC and in this browser profile. Clearing site data, another browser or IT policy means the library is gone unless you have a backup.
- To move to another PC, export a complete backup and import it there. You see a preview before anything changes.
- Optionally link the library to a file on disk (Innstillinger → Bibliotek), for example in a synced folder. This needs Chrome or Edge; Brave turns the File System Access API off.
- «Eksporter for deling» can remove author names and source references. It is not a backup.

## Reporting Problems

Open an [issue](https://github.com/morten-arntun/requirements-library/issues) with steps, browser and date. **Never attach real requirement data**; this repository is public. Use the demo library to reproduce problems when possible.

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

**Real data does not belong here.** Never commit real requirement data (backups, exports, per-subject files). It belongs in the private `requirements-data` repository; see [docs/data-repo-ci.md](docs/data-repo-ci.md). Tests and examples use synthetic fixtures.

Built with Vite, React, TypeScript, Tailwind CSS, Dexie and Ajv (precompiled validators, no `eval`).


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

**Testing a PR:** `npm run pr:try -- <n>` builds the PR locally in its own folder and port (`http://localhost:<4000+n>/pr-preview/pr-<n>/`); `npm run pr:rm -- <n>` removes it, `npm run pr:rm-all` removes every local PR build. See [docs/pr-previews.md](docs/pr-previews.md).

- `pr:try` stops before installing when less than 1 GB is free in the temp folder (`/tmp` is in RAM on Fedora). Free space with `npm run pr:rm-all`, or change the limit with `PR_MIN_FREE_MB=<MB>`.
- It stops if the build produced no `dist/index.html`, and deletes `node_modules` after building, so each PR build keeps only `dist/` and the source (a few MB). A rerun installs again.

## Specification

The master specification is in [docs/](docs/README.md): goals and principles (`spec.md`), data model (`data-model.md`), file formats and migration (`file-formats.md`, `schemas/`), workflow, export, UI, technical decisions and acceptance criteria. Agents start with [AGENTS.md](AGENTS.md).

## Configuration

[config.md](config.md) holds the app settings (import limits, requirement text lengths, default and available UI languages) in a JSON block. The block is read and validated against `schemas/config.schema.json` at build time, and the build fails if it is invalid. To change a setting, edit the value in `config.md`, commit, and let the Pages workflow rebuild and redeploy; there is no runtime configuration.

## License

[MIT](LICENSE)
