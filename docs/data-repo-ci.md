# Validating the Private Data Repository

Requirement data (backups and per-subject exports) lives in the private `requirements-data` repository, never in this public app repository. That repository can validate its JSON files on every push and pull request by checking out this repository and running its validator.

## Validator

```bash
npm run validate:files -- <paths, directories or globs...>
```

- Validates each file against `schemas/document.schema.json` with the same Ajv setup as the app (`scripts/ajv.ts`, Draft 2020-12, `strict`, `allErrors`, no data mutation). All exchange file types are covered: `backup`, `sharing`, `subject`, `package` and `manifest` (selected by `header.fileType`).
- Relative paths and globs are resolved against the directory `npm` was started from. A directory means all `*.json` files below it. Quote globs so the shell does not expand them.
- Each error is printed with a JSON Pointer to the failing value, for example `/requirements/0/code  schema.pattern: ...`. In GitHub Actions the errors are also shown as annotations on the file.
- Exit code: `0` if all files are valid, `1` if any file is invalid, unreadable or a pattern matched nothing, `2` on wrong usage.
- Only schema validation runs today. Domain checks (cross-file references, history rules and other checks from `data-model.md`) are being written in `src/core/validation/` and will be added to this validator later; they must then run on the combined library, not only on single files (see `export.md`, GitHub Validation).

## Example Workflow

Save as `.github/workflows/validate.yml` in `requirements-data`. It checks out the data repository at the workspace root and this repository's code and schemas under `app/`. Pin `ref` to a tag or commit when the schema version matters.

```yaml
name: Validate requirement data

on:
  push:
  pull_request:

permissions:
  contents: read

jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - name: Check out data
        uses: actions/checkout@v7
        with:
          fetch-depth: 0

      - name: Check out app (schemas and validator)
        uses: actions/checkout@v7
        with:
          repository: morten-arntun/requirements-library
          ref: main
          path: app

      - uses: actions/setup-node@v7
        with:
          node-version: lts/*
          cache: npm
          cache-dependency-path: app/package-lock.json

      - name: Install validator
        run: npm ci --prefix app

      - name: Validate changed JSON files
        env:
          EVENT: ${{ github.event_name }}
          PR_BASE: ${{ github.event.pull_request.base.sha }}
          PUSH_BEFORE: ${{ github.event.before }}
          HEAD: ${{ github.sha }}
        run: |
          base="$PUSH_BEFORE"
          [ "$EVENT" = "pull_request" ] && base="$PR_BASE"
          if [ -z "$base" ] || [ "$base" = "0000000000000000000000000000000000000000" ]; then
            # New branch or first push: validate everything
            git ls-files -- '*.json' > changed.txt
          else
            git diff --name-only --diff-filter=ACMR "$base" "$HEAD" -- '*.json' > changed.txt
          fi
          if [ ! -s changed.txt ]; then echo "No JSON files changed"; exit 0; fi
          xargs -d '\n' npm run --silent --prefix app validate:files -- < changed.txt
```

Notes:

- `npm run --prefix app` runs from the workspace root, so paths and annotations are relative to the data repository.
- Every changed `*.json` file is treated as an exchange file. Keep other JSON files (editor settings etc.) out of the repository, or narrow the pathspec, for example `-- 'subjects/*.json' manifest.json`.
- To validate the whole repository, run `npm run --prefix app validate:files -- subjects manifest.json` (adjust to the actual layout) instead of `.`, which would also include the `app/` checkout.
