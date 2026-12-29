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

Binding principles are in `docs/spec.md` (short; read it for any feature work). Limits and default language are in `config.md`. Skip `docs/changelog.md` and `docs/archive/` unless asked about history.

## Facts with one home

- Specification version: `docs/spec.md`. Current file format: `docs/file-formats.md`. Limits: `config.md`. Do not repeat these elsewhere; link instead.
- Code, schemas and stored values are English. UI text goes in `src/i18n/sections/*.en.ts` and `*.nb-NO.ts` together.

## Before a PR

Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build`; report results. Add a row to `docs/changelog.md` and bump the version in `docs/spec.md` when the specification changes. Update the roadmap status table when a step lands. A new file format needs an archived schema, a migration in `src/import-export/migrate.ts`, fixtures and a row in `docs/file-formats.md`.
