# Versions and Releases

App versions follow [Semantic Versioning](https://semver.org/) and are managed with [Changesets](https://github.com/changesets/changesets). The app version is the `version` in `package.json`. It is written into every export as `header.generator.version` and is separate from the file format version (`schemaVersion`, see `file-formats.md`).

## Every PR: add a changeset

```bash
npx changeset          # choose the level and write one or two sentences for CHANGELOG.md
npx changeset --empty  # only docs, tests or CI: no version change
```

This writes `.changeset/<random-name>.md`:

```md
---
"requirements-library": minor
---

Koblet bibliotekfil: biblioteket synkroniseres via en JSON-fil på disk.
```

Write the summary in Norwegian, from the user's point of view. One file per PR, so PRs never conflict over the version or the changelog. CI fails a PR without a changeset (`changeset status`).

| Level | Use when |
| --- | --- |
| **major** | Existing files or data no longer work without manual steps, or a feature is removed or changes meaning |
| **minor** | New feature, or a file format change with automatic migration (e.g. schema 1.4 → 1.5) |
| **patch** | Bug fix, text, styling or performance change without new behaviour |
| **empty** | Only docs, tests or CI |

A file format change is always at least **minor**. While the version is `0.x`, mark breaking changes as **minor** and describe the break in the summary: Changesets turns a **major** changeset into 1.0.0, also from 0.x. Use a major changeset only for the release that should become 1.0.0, when the app is taken into real use.

## Release: merge «Versjon: ny utgivelse»

1. After each merge to `main`, the Release workflow (`.github/workflows/release.yml`) opens or updates the PR «Versjon: ny utgivelse» (branch `changeset-release/main`). It shows the next version, combined from the highest level among the pending changesets, and the new `CHANGELOG.md` section.
2. Merge it when you want a release. Nothing is released before that; several feature PRs can collect in one release.
3. The version step runs `npm run release:version`: `changeset version` bumps `package.json`, writes `CHANGELOG.md` and deletes the used changesets. Then `tests/unit/fixture-version.test.ts` with `UPDATE_FIXTURES=1` rewrites the generator version in `tests/fixtures/valid/` and exports `tests/fixtures/project/P-2027-baseline-1.json` again, so the round-trip tests match.
4. After that merge there are no pending changesets, so the workflow tags `v<version>` and creates a GitHub release with that version's `CHANGELOG.md` section (once; an existing tag is left alone). Pages deploys `main` as before.

PRs opened by the workflow do not trigger CI by themselves (GitHub does not start workflows for changes made with `GITHUB_TOKEN`). Close and reopen «Versjon: ny utgivelse» to run CI before merging it.

Repository setting needed once: Settings › Actions › General › Workflow permissions › «Allow GitHub Actions to create and approve pull requests».

## Two change logs

- `CHANGELOG.md` (root, generated): what changed for users, per app version.
- `docs/changelog.md`: history of the specification. Add a row only when the specification changes (see `AGENTS.md`).

## Container image

When the release workflow tags `v<version>`, it calls `.github/workflows/docker.yml`, which pushes `ghcr.io/morten-arntun/requirements-library:<version>` and `:latest` (amd64, arm64). To rebuild an existing release, run the Docker workflow manually with the version. See [docker.md](docker.md).
