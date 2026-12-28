# Workflow: Revisions, Packages and Import

### Revisions

1. A new requirement is created as a draft.
2. First publication requires a revision comment, e.g. "First publication".
3. A requirement can have **at most one active draft**. "Create revision" copies the current published version into an editable draft; if a draft already exists, it is opened instead.
4. A draft can be discarded. A requirement that was never published (and therefore has no code) can be deleted entirely; published requirements can only be withdrawn.
5. Publishing requires a non-empty revision comment and creates a new immutable version.
6. "Withdraw" sets the requirement to `withdrawn` with a mandatory comment. Published versions are preserved and existing package references remain valid. Withdrawn requirements cannot be added to new package versions, and can be reactivated with a comment.
7. Earlier versions, dates and comments are preserved in JSON and shown in the app.
8. Comparing two versions shows changes in requirement text and the associated revision comment.
9. Packages point to specific published requirement versions; they are never updated automatically.

### Requirement Packages

Package versions are versioned exactly like requirements; there is no manual lock.

1. A new package is created with version 1 as a `draft`, and its contents can be changed freely.
2. A package version can reference only **published** requirement versions, never drafts.
3. "Publish package version" requires a revision comment and makes the version immutable (`published`). An empty package version cannot be published.
4. "Create revision" copies the latest published version into a new draft. The app warns when newer requirement versions exist. The user chooses which references to update, either one by one or with "Update all", which requires confirmation ("Are you sure?") and shows how many references will change.
5. A package can have at most one `draft` package version at a time. "Discard draft" (with confirmation) deletes it when a published version exists; the package then shows the latest published version again.
6. "Compare versions" shows the added, removed and updated requirement references between two versions of a package, with both revision comments.
7. A published package version taken into use by a project baseline shows "In use by <project code> (baseline n)" and can never be deleted (see `projects.md`).

**Git commits are supplementary file history, not a replacement for a requirement's revision comment.**

### Local Workflow

1. Open the app via URL and load the library from IndexedDB, or import a JSON file.
2. Create, edit and revise requirements in the app; drafts are saved locally automatically.
3. Publish a revision with a mandatory revision comment.
4. Export a complete JSON backup and store the file in a suitable place (e.g. OneDrive/SharePoint if approved).
5. Optionally export per-subject JSON files for GitHub and upload them manually.

## Mandatory File Validation

**One shared validation pipeline is used for all imports.** In the MVP only the complete JSON backup is implemented as a source. The pipeline is designed so that ZIP/manifest and GitHub can be added later without changing the validation rules. The same domain rules apply when creating and publishing in the app.

### Import Pipeline

1. Read the file with a file size limit (see Configuration in `data-model.md`) and safe error handling.
2. Parse JSON; reject invalid syntax.
3. Check `schemaVersion`; reject unknown versions or apply an explicit migration (1.0 → 1.1, see "Versioning and Migration" in `data-model.md`). Project files (`fileType: "project"`) are refused: they are opened in the project module instead.
4. Validate structure, required fields and data types against JSON Schema Draft 2020-12 with the chosen validator.
5. Validate UUIDs, unique requirement codes and version numbers.
6. Check internal references between requirements, revisions, categories and packages.
7. Check that published revisions have a revision comment and consistent history.
8. Compare with the existing library: new, identical, changed and conflicting objects.
9. Show a preview of changes, errors and warnings.
10. On conflict, **the import is cancelled** in full. The preview shows which objects conflict. No merging in the MVP.
11. Require explicit confirmation before import. Apply the update atomically in an IndexedDB transaction; on failure nothing changes.

### Errors That Stop Import

- Invalid JSON, unknown schema version or missing required fields.
- Wrong data types, invalid or duplicate identifiers.
- Broken references or packages pointing to unknown requirement versions.
- Published revisions without a comment, inconsistent version history or an attempt to change an already published historical version.
- Conflict where the same requirement/version has different content locally and in the import (the import is cancelled).
- A requirement code already used by a different requirement (different UUID).
- A package version referencing a draft, or a published package version or published project baseline with differing content.
- A file over the size limit or over the maximum number of objects.

### Warnings for Review

- New subject areas.
- Same title on different requirement IDs.
- Identical content that already exists.
- Requirement texts over 5,000 characters.
- Requirements with a different library prefix than the local library.
- Import file marked `redacted` (anonymised or without source references).

Imported text must never be interpreted as unsanitised HTML or JavaScript. Also limit file size and number of objects to prevent the browser from freezing. Test with corrupt, partial and conflicting files.

**Recovery:** Before replacing an existing library, the user is offered to export a complete backup. A failed import must never delete the working copy.
