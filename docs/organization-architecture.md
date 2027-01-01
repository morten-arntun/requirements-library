# Organization architecture: three modules, manifest and shared core

Design note. Not planned; see [implementation-roadmap.md](implementation-roadmap.md) (Possible later features). Written to settle the direction before format 1.6 («Opprinnelse») is finalized.

## Problem

Today one person keeps one library file with everything in it: subject areas, requirements, packages, projects and baselines. In an organization, several parties own requirements: IT owns network, security and access requirements, the BAS consultant owns ventilation and SD requirements, and external sources (Statsbygg, Bergen) publish their own. Packages and projects combine them. With one file, either one person owns everything, or requirements are copied between libraries and drift apart. The redact logic for sharing (remove drafts and projects) exists only because everything lives in one file.

## Three modules

The data flows one way, and each step refers only to published, locked versions in the step before it:

```
Sources (IT, BAS, Statsbygg …) → Kravregister → Pakkeverksted → Prosjekter
```

1. **Kravregister (federation).** Collects requirements from sources. Each source is its own library with an owner who reviews and publishes releases. The register reads published releases read-only, keeps «Opprinnelse» on every requirement, and shows what changed when a source publishes a new release. Requirements are edited only in their own source library.
2. **Pakkeverksted (packages).** Builds kravpakker that reference requirements by `source + requirement ID + version`, not copies. When a source publishes a newer version, the package shows «Ny versjon finnes», and the package owner decides whether to take it. Ansvarlig enhet belongs here.
3. **Prosjekter.** A project selects published package versions and locks them in a baseline, then handles deviations and status. Each project is its own read-only-referencing file. The existing project file (`src/import-export/projectFile.ts`, one project plus only the versions it uses, with `contentHash`) is already close to this.

| | Today | Three modules |
|---|---|---|
| Storage | One file with requirements, packages and projects | One file per source release, one package file, one file per project |
| Ownership | One person | Source owners, package owner, project managers |
| Reuse | Import copies requirements | References by ID and version, no copies |
| Updates | Manual re-import | «Ny versjon finnes» at each step |
| Sharing a project | Whole library, redacted | Only the project and the versions it uses |
| Complexity | Simple, one place | More files and cross-file references |

## Manifest

Needed as soon as there is more than one file. Two levels:

1. **Release header (in each source file).** Source ID, Organisasjon/utgiver, release version, date and a SHA-256 checksum of the canonical content. Extends today's `header` (`libraryId`, `fileType`); no separate file.
2. **Workspace manifest (one file).** Lists the sources in use with a pinned release and checksum, the package file and the projects:

```json
{
  "sources": [
    { "id": "it-krav", "release": "2027.1", "file": "it-krav-2027.1.json", "sha256": "…" },
    { "id": "bas-krav", "release": "3", "file": "bas-krav-3.json", "sha256": "…" }
  ],
  "packages": { "file": "kravpakker.json" },
  "projects": [{ "file": "prosjekt-skole-a.json" }]
}
```

What it gives: reproducible projects (rebuilt from exactly the pinned releases), updates as a comparison of pinned and newest release, integrity (a changed release fails its checksum), and loading one file instead of choosing many.

Rules: the app writes the manifest, users never edit it by hand. No manifest while working with one library, as today; it appears when a second source is added or projects are split out. This is not the per-subject ZIP manifest removed in PR 61: that one split one library into pieces, this one combines independent libraries, with its own name and schema.

## Shared core and separate apps

An organization version usually needs what the personal app should not have: logins (for example Entra ID), roles per subject area, concurrent editing, an audit log and a server. So the split is between local/file-based and server/users, not between the three modules. Both apps share one core and one file format:

```
packages/
  core/        models, schemas, validation, modules/ (shared)
  ui-kit/      shared components and views (shared)
apps/
  specfolio/   today's app: local, files, no server
  org/         server, logins, roles, workspace
```

## Current code

| Part | Ready to share | Work |
|---|---|---|
| `src/core/` (models, validation) | Mostly | Move `ChangeSet` type from `storage/repository.ts`; move `canonical.ts` and `migrate.ts` in from `import-export/`; move `environment.ts` (localStorage, demo mode) out |
| `src/modules/` | Almost | Only the `ChangeSet` import; no React, UI or i18n imports, errors are i18n codes |
| `src/import-export/` | Partly | Split pure JSON/bundle/migration/project-file logic from browser-only `docx.ts` and `fetchUrl.ts` |
| `schemas/` + `scripts/generate.ts` | Mostly | Generate into the shared package instead of `src/` |
| `src/storage/` | Interface ready | `Repository` holds one `LibraryData`; needs several documents, later a server implementation |
| `src/ui/` | Least | About 30 files import `storage/` directly; should go through one data layer (the workspace) |

The main new piece is a **workspace layer** between storage and the modules: it reads the manifest, loads source releases read-only plus the package and project files, and exposes a combined read view shaped like today's `LibraryData`, so most queries and UI keep working. Commands are routed to the file they change; cross-file references are validated against the manifest.

## Order

Each step is its own PR and useful on its own:

1. Format 1.6: «Opprinnelse» on requirements (planned step 4).
2. Move `ChangeSet`, `canonical` and `migrate` into `core/`, `environment` out. No behavior change.
3. Split `import-export/` into pure and browser-only parts.
4. Lint rule: `core/` and `modules/` may not import `ui/`, `storage/` or browser APIs.
5. Route the UI through one data layer instead of `storage/` directly.
6. Projects as their own files.
7. Package file with references by source, ID and version.
8. Several sources with release headers and the workspace manifest.
9. npm workspaces: `packages/core` and `apps/specfolio`, moving files only.
10. The org app on top, when an organization needs logins and roles.

Build 2–4 when convenient (small, no behavior change). Build 6–8 when a second requirement owner (IT or a BAS consultant) actually publishes requirements. Build 10 only when several people must edit the same subject area at the same time.
