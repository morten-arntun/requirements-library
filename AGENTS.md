# Agent guide

Static React/Vite app; data stays in the browser (IndexedDB). No backend, no login, no real requirement data in this repo.

## Read only what the task needs

| Task | Read |
| --- | --- |
| Entities, fields, domain rules | `docs/data-model.md` |
| JSON format, schemas, migration | `docs/file-formats.md`, `docs/workflow.md#import-pipeline` |
| Import, revisions, packages | `docs/workflow.md` |
| UI, labels, localisation | `docs/ui.md` |
| SVG illustrations | `docs/svg.md` |
| Export, captions, print | `docs/export.md` |
| Projects module | `docs/projects.md` |
| What to build next | `docs/implementation-roadmap.md` |
| Release checks | `docs/acceptance.md` |
| Versions, changesets, releases | `docs/releases.md` |

Binding principles are in `docs/spec.md` (short; read it for any feature work). Limits and default language are in `config.md`. Skip `docs/changelog.md` and `docs/archive/` unless asked about history.

## Facts with one home

- Specification version: `docs/spec.md`. Current file format: `docs/file-formats.md`. Limits: `config.md`. Do not repeat these elsewhere; link instead.
- Code, schemas and stored values are English. UI text goes in `src/i18n/sections/*.en.ts` and `*.nb-NO.ts` together.

## Testing a PR

Test a PR locally with `npm run pr:try -- <n>`; remove with `npm run pr:rm -- <n>` or `npm run pr:rm-all`. Nothing is published; Pages serves only `main`. Never put real requirement data in a preview. See `docs/pr-previews.md`.

## Before a PR

Run what CI runs (`.github/workflows/ci.yml`), after `npm ci`:

```bash
npm run typecheck        # generate + tsc -b
npm run lint             # oxlint; warnings are allowed, errors are not
npm test                 # Vitest, tests/unit/
npm run build
npm run validate:files -- tests/fixtures/valid
npx playwright install chromium   # once
npm run test:e2e         # Playwright, tests/e2e/, builds and serves the production bundle itself
```

`npm run generate` writes types, Ajv validators and the config module from `schemas/` and `config.md`; `dev`, `build` and `test` run it automatically. Generated files are not committed. Report the results in the PR.

Every PR adds a changeset: `npx changeset` (major / minor / patch, summary in Norwegian) or `npx changeset --empty` for docs, tests or CI only; CI fails without one. Never edit the `version` in `package.json` or `CHANGELOG.md` by hand: the «Versjon: ny utgivelse» PR does that and updates the fixtures (`docs/releases.md`). Add a row to `docs/changelog.md` and bump the version in `docs/spec.md` only when the specification changes. Update the roadmap status table when a step lands. A new file format needs the previous schema archived under `schemas/<version>/`, a transition in `src/import-export/migrate.ts`, fixtures in `tests/fixtures/` (`valid/`, `legacy-<version>/`), a row in `docs/file-formats.md` and a localised entry in `src/import-export/formatCatalogue.ts` (a test fails without it).
