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
10. Before publishing, require a name and explicit normative or informative role for each [supplementary block](data-model.md#supplementary-content-blocks) and non-blank wording for custom table and SVG figure captions. Copy caption inputs into new drafts. After publication, changing even just the role, caption mode or custom wording requires a new revision and comment. Compare blocks by stable ID and show additions, removals, moves and changes to name, content, role, caption mode and custom wording, including old and new values. Renumbering caused by a different export selection is not a revision.

11. Check non-blank requirement text at publication and on published import, independently of block content. Copy block order and references into new drafts. Validate target IDs and offsets on save and import. Compare ordering and reference edits as versioned changes, not changes to generated numbers. Never reorder a published revision in place.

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
5. Optionally keep the linked library file in a Git working copy and commit it ([git-sync.md](git-sync.md)).

## Mandatory File Validation

**One shared validation pipeline is used for all imports.** In the MVP only the complete JSON backup is implemented as a source. The pipeline is designed so that ZIP/manifest and GitHub can be added later without changing the validation rules. The same domain rules apply when creating and publishing in the app.

### Import Pipeline

Ordinary imports fail on any noncompliant SVG. Only a deliberate “Restore complete backup” / “Gjenopprett komplett sikkerhetskopi” action can use [restore quarantine](svg.md#restore-quarantine). Show affected revision and block IDs, reasons and restrictions in the localised preview. Require separate, explicit consent before restoring. Commit the validated data and quarantine records together or neither. Never retry an ordinary import automatically in restore mode.

Apply [SVG validation](svg.md#json-and-history) to every included revision before any image preview or commit. Check migrated output as well. Only direct paste or file selection in the draft editor may propose [reviewed cleanup](svg.md#input-and-review).

1. Read the file with a file size limit (see Configuration in `data-model.md`) and safe error handling.
2. Parse JSON; reject invalid syntax.
3. Read `schemaVersion` and file type without writing data. Direct project files to the read-only viewer. Reject missing, malformed, unknown or unsupported versions and incomplete migration paths. For a newer format explain that a compatible application is required. Validate the original against its declared source schema before conversion.
4. For an older supported file, run every [registered transition](file-formats.md#versioning-and-migration) once, oldest first, on a temporary copy. Validate against each target schema before proceeding. For the current format skip conversion. Only a valid current-format document may proceed to domain and conflict checks. Never modify the source file.
5. Validate UUIDs, unique requirement codes and version numbers.
6. Check internal references between requirements, revisions, categories and packages.
7. Check that published revisions have a revision comment and consistent history.
8. Compare with the existing library: new, identical, changed and conflicting objects.
9. Show a preview of changes, errors and warnings, including the [cumulative upgrade notice](ui.md#schema-upgrade-notices) for older files. A preview is not a committed upgrade.
10. On conflict, **the import is cancelled** in full. The preview shows which objects conflict. No merging in the MVP.
11. Require explicit confirmation before import and separate acknowledgement for review warnings. Commit exactly the validated result atomically in an IndexedDB transaction. Cancellation, validation or migration failure, conflict or transaction failure leaves the working library unchanged. Report the failed step and field path where available. After successful migration offer a new complete backup; do not record an export until one succeeds.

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

## Unsaved draft edits

“Save draft” remains the only action that changes a stored draft. While the editor has unsaved changes, the app keeps a recovery copy in local storage (`<namespace>.draftRecovery.<versionId>`, about half a second after the last edit). When the same draft is opened again and its stored version is unchanged, the editor offers «Gjenopprett endringer» / “Restore changes” or «Forkast» / “Discard”. Saving or discarding removes the copy; a copy for an older stored draft is dropped silently. The copy is not a backup and is not exported. Closing or reloading the tab still asks for confirmation.

## Importing Requirements and Packages

Import/eksport › Import has two choices (`src/import-export/bundle.ts`, `src/ui/import-export/ImportPanel.tsx`):

- **«Gjenopprett mitt bibliotek»**: this library's own complete backup, taken unchanged with history and projects (restore or move to another PC). A sharing file (`fileType: sharing` or `redacted`) and, when a library exists, a backup with another `libraryId` are refused with a button to «Hent krav fra andre».
- **«Hent krav fra andre»**: a backup or sharing file of another library. Only published versions are taken; the source's drafts, projects and baselines never are. The preview shows the source (organisation · library) and:
  - **Velg innhold:** check boxes per package and per subject area. A chosen package always brings every requirement version it references, also from unchosen subject areas; a chosen subject area brings all its requirements. Categories in use and their parents come along.
  - **Ditt bibliotek:** with no library in this browser, a name, prefix and optional organisation are required, and the content goes into that new library, never under the source's identity.
  - **«Bare siste versjon, som utkast»** (default): each active requirement becomes a new draft with a new ID, no code, version 1, the content of its latest published version, the current author, and the original code as source reference when none is set. Withdrawn requirements are skipped. **Koble fagområder** maps each source subject area to a local one or «Opprett nytt fagområde» (suggested by ID, subject prefix or name), so codes get your prefixes when published. Packages become new draft packages with the same sections but without requirement lines.
  - **«Med historikk»**: all published versions with the source's IDs, codes, authors and dates, using the normal merge rules.

Both choices can also read the file from an HTTPS URL («eller fra URL»). The server must allow CORS (raw GitHub files, GitHub Pages, public share links); `github.com/.../blob/...` links are turned into the raw file. No credentials are sent, and the size limit applies while downloading. The Content Security Policy allows `connect-src https:` for this.
