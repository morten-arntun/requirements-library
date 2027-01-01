# Implementation roadmap

Open work only. Step numbers are planning labels, not PR numbers. Delivered steps keep their acceptance criteria in the merged PRs and in [acceptance.md](acceptance.md); feature history is in [changelog.md](changelog.md).

Change the file version only when the data contract changes, not for a UI release. Keep unfinished features unavailable to users: reject unsupported operations explicitly rather than losing content or producing incomplete documents.

## Status

| Step | Delivery | Status | PR |
| --- | --- | --- | --- |
| 2 | Schema versioning and migration | Delivered | #2 |
| 3 | Upgrade dialog and changelog | Delivered | #3, #13 |
| 3a | Verification methods (format 1.2) | Delivered | #4 |
| 4 | Content block data model (format 1.3) | Delivered | #5 |
| 5 | Block editor and classification | Delivered | #5 |
| 6 | Table builder | Delivered | #6, #8 |
| 7 | Paste from Excel | Delivered | #14 |
| 8 | Numbering, references and printable package documents | Delivered | #9 |
| 9 | SVG validation, sanitisation and quarantine (format 1.4) | Delivered | #10 |
| 10 | SVG import and illustration editor | Delivered | #11 |

All milestones (M1–M5) are complete. Not in any step: a document view for project baselines, and native Word/PDF exporters.

## Delivery infrastructure: GitHub Pages previews

This work is independent of the feature sequence and does not change the JSON format. The [preview policy](pr-previews.md) describes the intended workflow, not a deployed feature.

- [x] Add per-PR storage and the localised preview banner before publishing any preview.
- [x] Automate trusted builds, publication, PR comments, updates and cleanup without replacing production or other previews.
- [ ] Pass the [preview acceptance checks](acceptance.md#pull-request-previews) and record the tested PRs and commits before enabling routine use.

## Checks for every delivery

Copy this checklist into each implementation PR. Merge only after review and the relevant [acceptance checks](acceptance.md).

- [ ] Run existing and new automated tests, type checking, lint and a production build. Report results.
- [ ] Verify import, export, revision history and frozen snapshots with synthetic fixtures. Never commit real requirement data.
- [ ] Check English and Norwegian Bokmål UI, including warnings and cancellation.
- [ ] Keep processing local without a new backend or external services. Update affected documentation and record any deferred checks.

## Open steps

### Self-hosting with Docker

Same static build served by Caddy in a container, published to GHCR on each release. No backend; data stays in the browser. See [docker.md](docker.md).

- [x] Dockerfile (Node build, Caddy runtime, non-root, read-only), Caddyfile with CSP and security headers, `docker-compose.yml` with optional HTTPS profile.
- [x] Image workflow: build on PRs touching Docker files; push `<version>` and `latest` (amd64, arm64) on release or manual run.
- [ ] Acceptance: after the first release with the image, make the GHCR package public, run `docker compose up -d` on a clean host, check headers, export/import and linked library file over HTTPS.

## Possible later features

Not planned. Record the reason and the trigger; move to Open steps when needed.

- **Hold in the JSON model.** The review queue keeps «På vent» in browser storage only, so holds do not follow a backup to another machine. If a hold needs a reason others can read, or must survive moving a library, add an optional `hold: { reason, since }` on the draft version (schema minor bump and migration). It ends when the draft is published or deleted.
- **Section templates («Pakkemaler»).** Ready-made section skeletons (headings only, up to three levels) to start a package from. Store them in the library JSON as an optional list (name and section tree), edited in Settings and unversioned; sections are copied when a package is created. Until then, copy an existing package («Kopier til ny pakke»). Build when copying packages is not enough.
- **Linked library folder, one file per subject area.** Let the linked library be a folder with a manifest and one canonical JSON file per subject area (the layout of the per-subject ZIP export), instead of one file. Gives smaller Git diffs and fewer merge conflicts when the folder is a Git working copy ([git-sync.md](git-sync.md)). Still no Git, tokens or server in the app. Needs: read and write of the folder through the File System Access API, atomic writes per file with a check that the manifest and files match, and a documented rule of one publisher per subject area so requirement numbers do not collide. Build when several people edit the same library through Git, or when one file gets too large to review.
- **Installable app with offline start (PWA).** Install from Chrome or Edge as its own window, start without a network, and make it more likely that the browser keeps the library data. No change to privacy: still no server, login or tracking. Cost: a service worker caches the app, so users can run an old version that cannot read newer file formats; show «Ny versjon tilgjengelig – last inn på nytt» instead of reloading automatically. Build with `vite-plugin-pwa`, add `worker-src 'self'` to the CSP (`index.html`, `docker/Caddyfile`), serve the service worker with `no-cache` on Pages and in Docker, and keep it off in local PR builds and the dev server. Tests: offline start and the update notice. Opening `.json` files by double-click (File Handling API) in a later step. Build when the app is used offline or on locked-down networks, or when browser storage eviction becomes a problem.
- **Organizations: three modules, manifest and shared core.** Split requirements (Kravregister, federated from sources such as IT and the BAS consultant), packages (Pakkeverksted, referencing requirements by source, ID and version) and projects into their own files, tied together by a workspace manifest with pinned releases and checksums. Later, move `core/` and `modules/` into a shared package so an organization app with server, logins and roles can share the format. Design, current code and order: [organization-architecture.md](organization-architecture.md). Build when a second requirement owner publishes requirements.

## Later decisions

Open questions that need a decision before more work is done in the area. Record the decision here and move the work to Open steps.

- **Keep export per fagområde?** The per-subject ZIP (one file per subject area and per package, with a manifest and checksums) only pays off with a Git data repository (`requirements-data`): small diffs per subject, fewer conflicts, CI errors pointing to one file, and single files that can be picked out. For one editor using a linked library file or complete backups, sharing export plus backup is enough. *If kept:* merge single-file import (PR 43). *If removed:* remove the export and set import, close PR 43, and keep `validate:files` for backups only. Decide when it is clear whether changes will be reviewed per subject in the data repository.
- **Selective import («Velg innhold»).** Instead of choosing between «Fullt bibliotek» and «Krav og kravpakker», show what the source contains (subject areas with requirement counts, packages and versions, projects) and let the user tick what to import, with «Velg alt» as a full restore. Dependencies are added automatically and shown as «Tas med fordi …»: a package version brings its requirement versions; a requirement brings all its versions, its subject area and categories with their parents; a project brings its baselines, their package versions and requirements; relations come along only when both requirements do. Requirements needed by a selected package cannot be left out. Then «Som de er» / «Aktive krav som Utkast» and the usual preview and all-or-nothing conflict checks. Estimated one medium PR (a pure selection function with tests and a selection step in the import panel). Decide after the first real import, together with the per-fagområde question above.
- **Projects follow requirement packages only.** Today a project is notified both of newer requirement versions and of newer package versions. If it accepts a newer requirement directly, the later package version shows up as a change with nothing to decide. Proposal: (1) projects are notified only through newer published package versions; withdrawn requirements get a badge until the package is revised; (2) every published requirement should be in at least one package, as a soft rule with a «Ikke i noen kravpakke» filter and a warning on publish; (3) after publishing a requirement revision, offer «Oppdater kravpakker som bruker kravet?», which creates or updates package drafts with the new version; (4) baselines that already accepted a requirement directly treat the same version in a new package version as handled, so no empty review is needed. Projects never change packages. Build when the double notifications get in the way in real projects.
