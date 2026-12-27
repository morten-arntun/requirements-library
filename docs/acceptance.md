# Acceptance Criteria

### Acceptance Criteria

- The app opens via URL without installation or its own login.
- One library supports several subject areas and requirements in several categories.
- Publishing, withdrawing and locking a package version without a comment is rejected.
- A requirement cannot have more than one active draft.
- Requirement codes are assigned at first publication, per subject area, and never change.
- An import with a conflict is cancelled without changes.
- A sharing export with anonymised author or without source references does not contain the omitted values.
- Changed values in `config.md` take effect after a new build.
- Package versions cannot reference drafts.
- Every example and test file validates against `document.schema.json`, and every invalid test file fails with a JSON Pointer path to the error.
- Relations in an imported backup are preserved unchanged on export, even without UI support.
- Old published requirement versions cannot be overwritten.
- Locked packages do not change when requirements get new revisions.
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
