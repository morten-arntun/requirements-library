# Acceptance Criteria

## Pull request previews

Before enabling [automatic previews](pr-previews.md), test with synthetic data only:

- **Eligibility:** Verify that forks, untrusted commits and failing checks cannot publish. Confirm a stale run cannot publish after a new push or closure.
- **Navigation:** Open two trusted PRs at once. Check each link, PR number, commit, English and Norwegian banner, assets, reload and deep links. Production must have no preview banner.
- **Storage:** In a disposable profile with synthetic data, give production and both previews distinct authors, languages and libraries. Edit, reload, migrate and reset one preview. Verify the other two stores are unchanged. Invalid preview metadata must not open production storage.
- **Updates:** Push a new commit. Verify the same URL and comment show the new tested commit, the preview retains its own data and a failed replacement is not marked ready.
- **Code-only merge:** Create a preview-only requirement and edit a synthetic record with the same ID as one in production. Merge the code and reopen production. Verify the original production wording, history, settings and baselines remain intact, the preview-only ID is absent and no data transfer is offered. Check a second preview is unchanged. Repeat with a schema upgrade and verify only production data is migrated in production.
- **Cleanup:** Close one PR without merging and merge the other. Check each retired URL stops serving the app, unrelated previews remain available and only the merge changes production. Verify that closing a PR does not clear browser data.

## Schema compatibility and migration

These automated checks are mandatory for every schema release. Use synthetic fixtures only. Version 1.3 below is a synthetic future format.

| Case | Expected result |
| --- | --- |
| Release completeness | Fail the release if any supported path lacks a schema, migration, localised change entry or regression fixture. Exercise each step and the full chain from every supported source in both browser and CLI validation. |
| 1.1 → 1.2 | Show only 1.2 before confirmation. Cancel leaves the source and working library unchanged. |
| 1.1 → 1.3 | Apply 1.2 then 1.3 exactly once. Show 1.3 expanded and 1.2 collapsed under one notice. Test independent toggles, expand/collapse all and omission of older entries. |
| Same format, different app build | No migration or upgrade notice. Normal validation and conflict detection still apply. |
| Invalid input or chain | Reject missing, malformed, unknown and newer versions, invalid source data, missing steps, invalid intermediate output and lossy mappings. A newer version prompts an app update. No partial writes. |
| Import safety | Review warnings require acknowledgement; errors cannot be bypassed. Simulate cancellation, a failing second step, a conflict and a transaction failure. Verify unchanged original and working data in every case. |
| History and round trip | Confirm a legacy import, export a current backup and reimport without false conflicts. Verify all [preservation invariants](file-formats.md#permanent-compatibility-contract), including exact published versions and baselines despite newer library revisions. Real edits to published content still conflict. |
| Offline UI | In both language packs check preview, impact, controls, success and backup action. Settings shows the complete history and supported versions without network access. |
| Other storage paths | Test upgrade and rollback of affected IndexedDB stores. Opening a read-only project file never imports it, changes the library or rewrites its stored hash. |

## Verification method

- Create a draft with Inspection, publish, revise to Test and reopen the backup. Confirm distinct methods in the two revisions. Clear the method in a draft and verify omission, not a stored placeholder. Reject unknown values.
- Validate old backups without inventing methods. Check a frozen 1.1 project against its original hash. Verify the method in a 1.2 project follows its pinned revision and is covered by the content hash.

## Wording and block references

- Attempt publication and published import with whitespace-only wording, a reference and a fully named normative table. Both must fail. Verify a text-only requirement remains valid and existing literal numbers are not converted.
- Render prose, a table, a figure, another table and the source reference in order. Move the second table ahead of the first in a draft. Confirm that its reference follows the UUID, not the old position. Verify the frozen original remains unchanged.
- Insert a reference after a supplementary Unicode character, edit text before it and reopen the JSON. Check correct placement, both languages, repeated occurrences and subset renumbering against preview and print. Prevent deletion of a referenced block. Reject out-of-range offsets and missing or foreign targets.

## SVG import and sanitisation

- Paste and upload the same static diagram with Norwegian text, dashed lines and local arrowheads. Verify matching results, correct labels and markers, no network activity, and identical approved content after JSON round-trip and in print preview.
- Add removable editor metadata. Verify a localised summary and safe preview before approval. Cancel and confirm the previous drawing is unchanged. Accept and verify only the cleaned string and its policy version are stored with the block metadata.
- Reject malformed XML, DTDs, active content, foreign HTML, external resources, unsupported styling and invalid references before preview. Test at and above each resource limit, including aggregate limits. Verify no execution, requests, partial edits or bypass via a claimed policy version.
- Include a formerly accepted historical SVG blocked by current policy in a complete backup. Ordinary import and standalone project opening must fail without rendering or writes. In explicit restore, verify cancellation and simulated transaction failure leave no data or quarantine records behind.
- Confirm restore into an empty browser. Compare original and re-exported backup content, revision IDs and snapshot hashes. Verify the warning replaces the figure everywhere, affected non-backup exports are blocked and unrelated requirements still work. Verify a replacement revision does not alter the original. Repeat with a draft violation, redacted input, oversized drawing or history conflict: the exception must not apply.

## Paste from Excel

- In both interface languages, paste a mixed Norwegian, US and UK range containing `12,5`, `12.00`, `1,250`, `01/02/2026` and `001.360.01` as separate cells. Test HTML and TSV. Verify the exact strings in preview, saved JSON, reopened table and print output. Switching language must not change them.

- [Paste a range](ui.md#paste-from-excel) with four columns and four rows, first as Excel HTML and then as plain TSV. With headings enabled expect three data rows; without headings expect four. Check that `001`, `12,5`, `ÆØÅ`, quoted multiline text and trailing blank cells survive editing, JSON reopening and print preview.
- Paste over populated draft cells from an interior position, extending both dimensions. Verify the preview flags overwrites including blank replacements. Cancel without changes, then confirm and undo once to restore all values and dimensions. Check unaffected cells, headings, classification and custom caption throughout.
- Verify merged-cell warning and flattening, rejection of ragged TSV without partial edits, and import of a calculated value without its formula. HTML formatting and active content must not survive, execute or cause network requests. Confirm that read-only views cannot be changed by pasting.

## Block classification and captions

- For both [tables and SVG figures](ui.md#table-and-svg-figure-captions), verify that Automatic tracks name edits, Custom initially copies the name and later ignores renames, and toggling modes restores unsaved wording during editing. Saving Automatic omits custom text. Missing mode behaves like Automatic.
- Reject unknown modes and published custom captions with absent or whitespace-only text. Allow an incomplete draft. Verify only the wording is editable, and that changing role or order updates the generated parts in both modes.
- Round-trip a table and an SVG figure with custom captions through JSON and freeze a baseline. Change only the caption mode or wording in a new revision. Verify the comparison shows the change, the old baseline keeps its wording, and a subset export renumbers each type independently without altering that wording.
- Replace an SVG in a draft and check that its name, role and custom wording remain intact. Verify the caption appears once as plain text below the drawing and that changing the caption leaves SVG content unchanged.

- Import and re-export a text-only library without adding blocks, changing history or introducing conflicts. A draft with an unnamed or unclassified block saves but cannot be published. Reject a published import with either field missing or an unknown role.
- Publish a `should` requirement with a normative table and an informative illustration. Neither changes the parent obligation. Change only the role in a new revision and verify the comparison highlights it while the old package and baseline retain the old role and caption.
- Render a table, a figure and another table in separate sections. Expect “Tabell 1”, “Figur 1”, “Tabell 2”, each with its own name and role. Export only the last table and expect “Tabell 1”. Reordering updates numbers but never the requirement version.
- Verify the [caption examples](export.md#generated-captions) in both languages, unchanged author text, and matching preview and print/PDF output, including a table spanning pages. Apply the same checks to Word when supported.

## General acceptance criteria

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
