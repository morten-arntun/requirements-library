# Pull request previews

**Status: planned, not deployed.** This is the delivery policy for the application, not a new JSON format or an instruction to publish requirement data. Until the [acceptance checks](acceptance.md#pull-request-previews) pass, use the [local development server](../README.md#development) to test a feature branch.

## How to review a change

Once previews are enabled:

1. Wait for CI to pass. Find the preview link in the PR comment and check that its commit matches the latest PR head.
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
