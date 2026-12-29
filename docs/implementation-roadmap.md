# Implementation roadmap

Specification 0.14, PR #1, defines the original plan. Step 3a adds verification methods before content blocks. Step numbers are planning labels, not reserved GitHub PR numbers. Record the actual PR and test evidence when each delivery merges. Unchecked items are planned work, not released features.

## Dependencies and milestones

| Step | Delivery | Requires | Target JSON format | Milestone on completion |
| --- | --- | --- | --- | --- |
| 2 | Schema versioning and migration | PR #1 | 1.1 | |
| 3 | Upgrade dialog and changelog | 2 | 1.1 | M1: Safe upgrades |
| 3a | Predefined verification methods | 3 | 1.2 | Revision-specific verification |
| 4 | Content block data model | 3a | 1.3 | |
| 5 | Block editor and classification | 4 | 1.3 | M2: Structured content |
| 6 | Table builder | 5 | 1.3 | |
| 7 | Paste from Excel | 6 | 1.3 | M3: Technical tables |
| 8 | Numbering, references and exports | 7 | 1.3 | M4: Document output |
| 9 | SVG validation, sanitisation and quarantine | 8 | 1.4 | |
| 10 | SVG import and illustration editor | 9 | 1.4 | M5: Tables and illustrations |

Format 1.3 supports tables. Format 1.4 adds static SVG illustrations (steps 9 and 10). Change the file version only when the data contract changes, not for a UI release. Use synthetic future formats until their schemas ship. Keep unfinished features unavailable to users: reject unsupported operations explicitly rather than losing content or producing incomplete documents.

## Delivery infrastructure: GitHub Pages previews

This work is independent of the feature sequence and does not change the JSON format. The [preview policy](pr-previews.md) describes the intended workflow, not a deployed feature.

- [ ] Add per-PR storage and the localised preview banner before publishing any preview.
- [ ] Automate trusted builds, publication, PR comments, updates and cleanup without replacing production or other previews.
- [ ] Pass the [preview acceptance checks](acceptance.md#pull-request-previews) and record the tested PRs and commits before enabling routine use.

## Checks for every delivery

Copy this checklist into each implementation PR. Merge only after review and the relevant [acceptance checks](acceptance.md).

- [ ] Run existing and new automated tests, type checking, lint and a production build. Report results.
- [ ] Verify import, export, revision history and frozen snapshots with synthetic fixtures. Never commit real requirement data.
- [ ] Check English and Norwegian Bokmål UI, including warnings and cancellation.
- [ ] Keep processing local without a new backend or external services. Update affected documentation and record any deferred checks.

## M1: Safe upgrades

### 2. Schema versioning and migration

- [x] Register supported JSON Schema Draft 2020-12 contracts and ordered migrations. Share validation between browser and CLI.
- [x] Validate the source and each intermediate result on a temporary copy. Commit atomically; preserve the original file and working library on failure.
- [x] **Accept when:** 1.1 round-trips without loss, and a simulated failed second migration, conflict or cancelled transaction leaves no partial writes. Follow the [migration contract](data-model.md#versioning-and-migration).

PR #2: 580 Vitest tests and 10 Chromium tests passed locally. CLI validation accepted all nine current and legacy fixtures. At step 2 the production format remained 1.1; multi-step tests use synthetic versions.

### 3. Upgrade dialog and changelog

- [ ] Show source and target versions, impact, expandable release notes, warnings, confirmation and cancellation. Explain unsupported newer files. List supported versions in settings and offer a fresh backup after success.
- [ ] **Accept when:** a simulated 1.1 to 1.3 upgrade shows 1.3 expanded and 1.2 collapsed, migrates oldest first and works in both languages. An app-only update shows no [upgrade notice](ui.md#schema-upgrade-notices).

## M2: Structured content

### 4. Content block data model

- [x] Define the 1.3 schema, types, migration and fixtures for ordered optional blocks, stable UUIDs, string headings and cells, roles, caption inputs and same-version [block references](data-model.md#block-references).
- [x] Preserve order, content and references in revisions, backups, packages and frozen snapshots. Reserve SVG support for step 9; do not accept unchecked illustrations.
- [x] **Accept when:** migrating a 1.1 text-only library creates no engineering revisions or empty block fields. A synthetic table and its references survive JSON round-trip without changing published history.

### 5. Block editor and classification

Numbering is local. Imported references are listed by code point offset and must be removed before editing prose; reference insertion comes in step 8.

- [x] Keep required prose first, sortable blocks second and source references last. Support adding, editing, moving and removing blocks. Protect referenced targets from deletion.
- [x] Provide explicit normative or informative roles, automatic or custom wording, live preview, draft validation and revision comparison. Exercise shared controls with fixtures before enabling individual builders.
- [x] **Accept when:** a draft can be incomplete, but publication rejects blank prose, missing names or roles and blank custom wording. Reordering a draft leaves prior versions untouched.

## M3: Technical tables

### 6. Table builder

- [x] Create editable [plain-text grids](ui.md#table-builder), define headings, add, move and remove rows and columns, validate shape, preview and show changed cells across revisions.
- [x] **Accept when:** create, publish, revise, export to JSON and reopen a table. Verify both revisions retain the exact original cell strings and order.

### 7. Paste from Excel

- [ ] Implement [clipboard paste](ui.md#paste-from-excel) from HTML tables and quoted TSV. Keep displayed strings independent of locale. Preview headings, merged cells, expansion and overwrites; support cancellation and single-step undo.
- [ ] **Accept when:** mixed Norwegian, US and UK values, leading zeros, multiline text and empty cells round-trip unchanged. Cancellation and undo preserve the previous grid. No formulas execute or external resources load.

## M4: Document output

### 8. Numbering, references and exports

- [x] Assign independent table and figure numbers after selection. Insert references by stable ID. Use [generated captions](export.md#generated-captions) in preview and print, with repeated table headings across pages. Exercise figure layout with trusted placeholders until step 9.
- [x] **Accept when:** exporting only the requirement containing Table 5 makes it Table 1 and updates its references in preview and print. Reopening a frozen baseline preserves its own wording and order. Native Word and PDF exporters remain deferred.

- Delivered without waiting for step 7 (Excel paste is postponed). Package versions have a document view (`#/package/<code>/document/<n>`) with a requirement selection, inline references, generated captions and browser print / Save as PDF. Authors insert references at the caret in the draft text. Figures use the same counter logic; no figure blocks exist until format 1.4. A document view for project baselines is not part of this delivery. Tests: `tests/unit/documents.test.ts`, `tests/e2e/document.spec.ts`.

## M5: Tables and illustrations

### 9. SVG validation, sanitisation and quarantine

- [x] Define the 1.4 illustration contract, migration and separate policy version. Implement the [static SVG profile](svg.md#static-profile), documented resource limits, isolated rendering and validation on JSON input and use. Keep paste and upload disabled.
- [x] Add [restore quarantine](svg.md#restore-quarantine) only for eligible historical drawings in confirmed complete backup restores. Preserve originals as inert data and block affected document exports.
- [x] **Accept when:** test the full 1.0 through 1.4 chain. Verify rejected drawings never render or fetch resources, ordinary imports remain atomic and approved recovery preserves history without exposing blocked content.
- Delivered: format 1.4 `illustration` blocks, policy `svg-static-1`, isolated `img` rendering with placeholders for failing drawings, quarantine only on a separately confirmed restore of a complete unredacted backup, and blocked sharing, project and document exports. Tests: `tests/unit/svg-policy.test.ts`, `tests/unit/svg-quarantine.test.ts`, `tests/e2e/svg.spec.ts`, migration tests for 1.3 → 1.4.

### 10. SVG import and illustration editor

- [x] Enable local paste and file selection through the tested policy. Show only the validated preview, report removals and require approval for modifications. Support replacement, alternative text, roles and shared caption controls.
- [x] Compare approved drawings across revisions and connect them to references, frozen projects, preview and print.
- [x] **Accept when:** import a compatible synthetic engineering diagram, publish it, replace it in a new revision and reopen the original baseline without source files. Verify the old drawing, caption and references remain intact. Cancellation or rejection must leave the current figure unchanged.
- Delivered: «Legg til figur» / «Erstatt tegning» with paste and file selection, local review (`src/core/svg/sanitize.ts`) with Godkjent / Endret / Avvist, removal counts and required approval for modified drawings; optional `altText`; figure captions, references, comparison, package documents and print use the same approved drawing. Tests: `tests/unit/svg-review.test.ts`, `tests/e2e/svg-editor.spec.ts`.
