# Pull request previews

**Status: local only.** PR builds run on your own machine (`scripts/local-pr.mjs`). Nothing is published, and the GitHub Pages site serves only production from `main`. Hosted previews were tried and removed (PR #15–#17) to keep the production site untouched and maintenance low. App side: `src/core/environment.ts` and the banner in `AppShell.tsx`. This is the delivery policy for the application, not a JSON format.

## Commands

Run from a clone of this repository. Each PR gets its own folder `<tmp>/reqlib-pr/pr-<n>/` (a git worktree), so your working copy is never touched.

| Command | Effect |
| --- | --- |
| `npm run pr:try -- <n>` | Fetch the PR head, install, build and serve it at `http://localhost:<4000+n>/pr-preview/pr-<n>/`. Rerun to update to the latest commit. Stop with Ctrl+C. Stops before installing when less than 1 GB is free in the temp folder (`PR_MIN_FREE_MB` changes the limit), and stops if the build produced no `dist/index.html`. After building it deletes `node_modules` and build caches, so each build keeps only `dist/` and the source (a few MB); a rerun installs again. |
| `npm run pr:rm -- <n>` | Remove the local build of PR `<n>`. |
| `npm run pr:rm-all` | Remove every local PR build. |

## How to review a change

1. Wait for CI to pass, then run `npm run pr:try -- <n>`. Check that the banner shows the PR number and the latest commit.
2. Use synthetic data only: the demo library or [tests/fixtures/valid](../tests/fixtures/valid). Never import a working library or real project files.
3. Exercise the change, reload, then export and reopen a test backup. Record the tested commit and results on the PR. Rerun after new commits.
4. Merge code only, never a preview database or its exports. Remove the build with `npm run pr:rm -- <n>`.

## Separate storage

A local build gets `VITE_PREVIEW_PR` and `VITE_PREVIEW_COMMIT` and is served from `/pr-preview/pr-<n>/`. The app then uses the namespace `reqlib-preview-<n>` and shows the [preview banner](ui.md#preview-banner). If the metadata is malformed or the path does not match, it stops before opening storage and never falls back to `reqlib`. Each PR also has its own port, which is its own browser origin, so previews cannot read each other's data or production's.

## Demo library and reset

The first-run screen offers «Last inn demobibliotek» / “Load demo library”, which starts «Demomodus» as in production: a made-up library (prefix `DEMO`) built with the app's own operations, in the preview's own demo namespace (`reqlib-preview-<n>-demo`), with the banner and «Avslutt demomodus» (see docs/ui.md). In production the app also warns when a `DEMO` file is imported into a real library. Code: `src/demo/demoLibrary.ts`.

## No database merges

Preview data is disposable. Never merge, copy or promote a preview database, its settings or backups into production or another PR. Merging deploys application code only; production keeps its `reqlib` database and migrates it in place from its own data. Removing a local build does not clear its browser data; clear it in the browser if needed.

## «Endringsinfo»

After building, `pr:try` writes `dist/preview-info.json`. The preview banner then shows the PR title and a button «Endringsinfo» / “Change info” with:

- the PR description, branch, commit, author and build time, plus a link to the PR (from `gh pr view`; without a working `gh` only the commit message is shown),
- the changesets the PR adds (level and summary, see `releases.md`),
- the commits on top of `main`,
- the branch's `CHANGELOG.md`.

The file is only written for local PR builds and only read when the app runs as a preview; production builds never contain or request it.
