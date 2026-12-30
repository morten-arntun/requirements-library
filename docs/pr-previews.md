# Pull request previews

**Status: implemented, in trial.** Workflows: `.github/workflows/preview-build.yml` (unprivileged build) and `.github/workflows/pages.yml` (approval, publication, cleanup). App side: `src/core/environment.ts` and the banner in `AppShell.tsx`. Routine use starts when the [acceptance checks](acceptance.md#pull-request-previews) pass on real PRs. This is the delivery policy for the application, not a new JSON format or an instruction to publish requirement data.

## How to review a change

1. Wait for CI and **Preview build** to pass. In the repository's Actions tab, open the **Deploy to GitHub Pages** run for the PR and approve the `pr-preview` deployment. That approval is the trust decision for this exact commit; a new commit needs a new approval. Find the preview link in the PR comment and check that its commit matches the latest PR head.
2. Open the link in a dedicated test browser profile that has never opened production. Check the banner for the PR number and short commit ID. If either is wrong or the banner is missing, stop.
3. Create a test library or import a synthetic backup from [tests/fixtures/valid](../tests/fixtures/valid). Never import a working library, real project files or personal author details.
4. Exercise the change, reload, then export and reopen a test backup. Record the tested commit and results on the PR. Retest after new commits.
5. Merge only after review. Merge code only, never a preview database or its exports. Closing without merging must not change the production app.

## Branches and URLs

Keep one application repository. Branch from `main`, open a PR and merge the reviewed change back into `main`. No permanent `develop` branch or second application repository is required. Keep real data in the separate private data repository, outside the build and deployment process.

| Environment | GitHub Pages path | IndexedDB | Local storage prefix |
| --- | --- | --- | --- |
| Production from `main` | `/requirements-library/` | `reqlib` | `reqlib.` |
| Preview for PR 6 (example only) | `/requirements-library/pr-preview/pr-6/` | `reqlib-preview-6` | `reqlib-preview-6.` |
| Preview for PR 7 (example only) | `/requirements-library/pr-preview/pr-7/` | `reqlib-preview-7` | `reqlib-preview-7.` |

Use the numeric PR number, not the branch name or commit, for the path and storage namespace. Keep production keys `reqlib.author` and `reqlib.language` unchanged. Scope all preview settings, working data, migrations and reset operations to that PR. Never copy production data into previews. If preview metadata is missing, invalid or inconsistent with the path, stop before opening storage. Never fall back to production.

## How it is built

- `preview-build.yml` runs on `pull_request` with a read-only token and no secrets, for same-repository PRs only. It type-checks, runs the unit tests and builds with `VITE_PREVIEW_PR` and `VITE_PREVIEW_COMMIT`, then uploads the static files with `preview.json`.
- `pages.yml` runs in the trusted context of `main`. After approval it checks that the PR is open, targets `main`, comes from this repository and that its head is the built commit. A run for an older commit is skipped. It never executes files from the artifact.
- Approved previews are stored on the `gh-pages` branch (storage only; Pages is served from the workflow). Every publication builds production from `main`, adds the stored previews under `pr-preview/` and deploys the whole site, so neither side can erase the other. Closed PRs are removed on every publication: at once when a merge deploys `main`, otherwise by the daily reconcile run (03:17 UTC) or a manual run of the workflow.
- A new commit marks the PR comment stale at once. A failed build is reported and nothing is published.
- The app reads the PR number and commit at build time. If they are malformed or the page is not served from its own `/pr-preview/pr-<n>/`, it stops before opening storage.

## Demo library and reset

In previews and the local dev server only, the first-run screen offers «Last inn demobibliotek» / “Load demo library”. It builds a made-up library (prefix `DEMO`) with the app's own operations, so it always matches the PR's data model: three subject areas, published, revised, withdrawn and draft requirements, a table, an SVG figure, a published package and a project. Settings → Library has «Tilbakestill forhåndsvisning» / “Reset preview”, which clears only this preview's IndexedDB and `reqlib-preview-<n>.` keys. Production never shows either, and warns when a `DEMO` file is imported. Code: `src/dev/demoLibrary.ts`.

## No database merges

Each preview starts with an empty, disposable library on first use. Updating the same open PR may reuse its own test data. Never merge, copy, synchronise or promote a preview database, its records, settings or backups into production or another PR. Do not offer a transfer action or use a preview export to seed production. Test backup round trips only within the same preview.

Merging a PR deploys application code, not browser data. Production continues to use its existing `reqlib` database. A required schema migration may upgrade that database in place using only its own data, never a preview store. No release or cleanup job may read or upload browser databases.

**A different path is not a security boundary.** [GitHub Pages project sites](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) under this account share a hostname. [Browser storage is scoped by origin](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Same-origin_policy), not path. Separate names prevent accidental overlap, but code on the same origin can still access other databases. Use a separate browser profile even for trusted previews. Require a separate origin before considering untrusted code.

## Deployment lifecycle

- **Eligibility:** Only trusted, same-repository PRs targeting `main` qualify. Require a maintainer trust decision for the exact revision before publishing. A same-repository branch alone is not proof of trust. Skip forks and untrusted revisions. Never execute PR code in a privileged publishing job.
- **Build:** Run the existing CI checks with read-only access and no deployment secrets. Build static assets for the PR subpath. Preserve the production content security policy and local-only data handling. Include the [preview banner](ui.md#preview-banner) on every view.
- **Publish:** After checks and trust approval, verify the artifact belongs to the current open PR and tested commit. Publish only its static output under its assigned path. Post or update one PR comment with the preview URL, commit and test-data warning.
- **Update:** On a new commit, mark the old link stale until the replacement passes. Reuse the path and namespace. Never claim a failed build is ready or let an older run overwrite a newer one.
- **Coordinate:** Publish one complete Pages site containing the production build from `main` and eligible previews. Serialize publication and reconcile against current PR state. A preview must never replace the root build, and deploying `main` must not erase unrelated previews.
- **Clean up:** On close or merge, remove the preview path and retire the link. Reopening requires fresh eligibility checks. Removing hosted files does not erase browser storage. Discard the dedicated test profile when finished; do not clear site-wide storage in the production profile.
