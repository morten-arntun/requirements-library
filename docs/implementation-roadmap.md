# Implementation roadmap

Open work only. Step numbers are planning labels, not PR numbers. Delivered steps keep their acceptance criteria in the merged PRs and in [acceptance.md](acceptance.md); feature history is in [changelog.md](changelog.md).

Change the file version only when the data contract changes, not for a UI release. Keep unfinished features unavailable to users: reject unsupported operations explicitly rather than losing content or producing incomplete documents.

## Status

| Step | Delivery | Status | PR |
| --- | --- | --- | --- |
| 2 | Schema versioning and migration | Delivered | #2 |
| 3 | Upgrade dialog and changelog | Partly: import shows compatibility states; dialog items below are open | #3 |
| 3a | Verification methods (format 1.2) | Delivered | #4 |
| 4 | Content block data model (format 1.3) | Delivered | #5 |
| 5 | Block editor and classification | Delivered | #5 |
| 6 | Table builder | Delivered | #6, #8 |
| 7 | Paste from Excel | **Open** (postponed) | |
| 8 | Numbering, references and printable package documents | Delivered | #9 |
| 9 | SVG validation, sanitisation and quarantine (format 1.4) | Delivered | #10 |
| 10 | SVG import and illustration editor | Delivered | #11 |

Milestones M1 (safe upgrades) and M3 (technical tables) stay incomplete until steps 3 and 7 are done. M2, M4 and M5 are complete. Not in any step: a document view for project baselines, and native Word/PDF exporters.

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

## Open steps

### 3. Upgrade dialog and changelog

- [ ] Show source and target versions, impact, expandable release notes, warnings, confirmation and cancellation. Explain unsupported newer files. List supported versions in settings and offer a fresh backup after success.
- [ ] **Accept when:** a simulated 1.1 to 1.3 upgrade shows 1.3 expanded and 1.2 collapsed, migrates oldest first and works in both languages. An app-only update shows no [upgrade notice](ui.md#schema-upgrade-notices).

### 7. Paste from Excel

- [ ] Implement [clipboard paste](ui.md#paste-from-excel) from HTML tables and quoted TSV. Keep displayed strings independent of locale. Preview headings, merged cells, expansion and overwrites; support cancellation and single-step undo.
- [ ] **Accept when:** mixed Norwegian, US and UK values, leading zeros, multiline text and empty cells round-trip unchanged. Cancellation and undo preserve the previous grid. No formulas execute or external resources load.
