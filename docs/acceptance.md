# Acceptance Criteria

### Acceptance Criteria

- The app opens via URL without installation or its own login.
- One library supports several subject areas and requirements in several categories.
- Publishing a requirement or a package version, and withdrawing, without a comment is rejected.
- A requirement cannot have more than one active draft.
- Requirement codes are assigned at first publication, per subject area, and never change.
- An import with a conflict is cancelled without changes.
- A sharing export with anonymised author or without source references does not contain the omitted values.
- Changed values in `config.md` take effect after a new build.
- Package versions cannot reference drafts.
- Every example and test file validates against `document.schema.json`, and every invalid test file fails with a JSON Pointer path to the error.
- Relations in an imported backup are preserved unchanged on export, even without UI support.
- Old published requirement versions cannot be overwritten.
- Published package versions do not change when requirements get new revisions.
- A full JSON backup can be restored in an empty browser without loss of revision comments or relations.
- Export → import into an empty browser → new export produces a byte-identical file.
- Invalid JSON, broken references and conflicts stop the import without partial data loss.
- The app works under a CSP without `unsafe-eval`.
- The validator does not change imported values; JSON Schema and generated TypeScript types match.
- The same test set gives consistent results in the app and in any GitHub Actions validation.
- Per-subject export does not duplicate requirements and has a documented manifest/file structure.
- No requirement data leaves the browser without explicit user action.
- Local use is independent of GitHub.
- Every UI string exists in both `en` and `nb-NO`; a missing `nb-NO` key fails the build. Switching language changes the UI without changing library data or exports.

### Project Module (0.13, from `projects.md`)

- Package versions are published with a mandatory comment and cannot be changed afterwards; there is no manual lock.
- Existing backups with `locked` package versions import and are migrated to `published`.
- A project baseline pins exact package and requirement versions; later library changes do not alter it.
- Updated, added, removed and withdrawn requirements are detected and listed in a change review.
- Every review item requires accept, reject or deviation with a comment before the baseline can be published.
- Exported project files validate against the schema, contain only the referenced data, are marked read-only and carry a content hash; a modified file is detected when opened.
- Package versions used by a published baseline cannot be deleted and show which projects use them.
