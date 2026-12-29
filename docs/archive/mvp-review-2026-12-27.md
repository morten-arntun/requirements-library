# MVP Review

**Reviewed:** 2026-12-27, branch `feat/review`, against spec version 0.9.
**Scope:** every acceptance criterion in [acceptance.md](../acceptance.md) and every binding principle in [spec.md](../spec.md).

Status values: **met** (implemented and covered by an automated test or a checkable build artefact), **partly** (implemented with a documented limitation), **not met**.

Test references: unit tests are in `tests/unit/` (Vitest), end-to-end tests in `tests/e2e/` (Playwright against the production build under the real CSP).

## Acceptance Criteria

| # | Criterion | Status | Evidence |
| --- | --- | --- | --- |
| A1 | The app opens via URL without installation or its own login. | met | Static Vite build deployed by `.github/workflows/pages.yml`; `e2e/smoke.spec.ts` "app loads without console errors, CSP violations or foreign requests"; no login code anywhere in `src/`. |
| A2 | One library supports several subject areas and requirements in several categories. | met | `requirements.test.ts` "creates subject areas with a sequence starting at 1 and unique prefixes", "edits, adds subcategories and deletes only unused categories"; `domain.test.ts` "accepts a three-level category tree"; fixture `backup-large.json`. |
| A3 | Publishing, withdrawing and locking a package version without a comment is rejected. | met | `requirements-flow.test.tsx` "create library → … → compare" (empty publish comment rejected), "withdraws and reactivates with mandatory comments"; `packages.test.ts` "requires a non-empty comment and content"; `domain.test.ts` "rejects blank revision comments on published versions", "rejects blank comments"; invalid fixture `published-without-comment.json`. |
| A4 | A requirement cannot have more than one active draft. | met | `requirements.test.ts` "creates a revision from the current published version, at most one draft", "rejects a second draft through domain validation"; `domain.test.ts` "rejects two drafts for one requirement"; `import.test.ts` "treats a second draft against the library as a conflict". |
| A5 | Requirement codes are assigned at first publication, per subject area, and never change. | met | `requirements.test.ts` "assigns codes at first publication and increments the sequence", "keeps the code when primary subject area or prefixes change", "never reuses numbers after deleting an unpublished requirement"; `requirements.test.ts` "rejects code changes, lifecycle rewrites and sequence decreases"; `immutability.test.ts`; `requirements-flow.test.tsx` "confirms a library prefix change and keeps existing codes". |
| A6 | An import with a conflict is cancelled without changes. | met | `import.test.ts` "comparison with an existing library" block (conflicts on published versions, codes, sequence decrease, second draft); `import-export.test.tsx` "cancels a conflicting import and lists the conflict". |
| A7 | A sharing export with anonymised author or without source references does not contain the omitted values. | met | `export.test.ts` "sharing export" block ("anonymised and without source references: values are gone and the file validates", "only anonymised", "only without source references"); `import-export.test.tsx` "removes author names and source references and does not count as a backup". |
| A8 | Changed values in `config.md` take effect after a new build. | met | `scripts/generate.ts:90-100` reads and validates `config.md` on every `npm run build`/`test`; `i18n.test.ts` "the generated config equals the JSON block in config.md" (added in this review). |
| A9 | Package versions cannot reference drafts. | met | `packages.test.ts` "references only published versions"; `domain.test.ts` "rejects a reference to a draft version". |
| A10 | Every example and test file validates against `document.schema.json`, and every invalid test file fails with a JSON Pointer path. | met | `schema.test.ts` "document schema: valid/invalid fixtures", "has an expectation for every invalid fixture"; `validate-files.test.ts` "invalid fixtures fail at the expected JSON Pointer"; gate `npm run validate:files -- tests/fixtures/valid`. |
| A11 | Relations in an imported backup are preserved unchanged on export, even without UI support. | met | `storage.test.ts` "round-trips backup-full.json"; `import.test.ts` "round trip"; `e2e/import-export.spec.ts` "import a complete backup, keep it after reload and export it byte-identically" (`backup-full.json` contains relations). No relation UI, as specified. |
| A12 | Old published requirement versions cannot be overwritten. | met | Single enforcement point `LibraryProvider.apply()` → `validateChange()` (`src/core/validation/validateChange.ts:42`); `validate-change.test.ts`; `requirements.test.ts` "history protection"; defence in depth in the IndexedDB repository: `storage.test.ts` "immutability guard" block. |
| A13 | Locked packages do not change when requirements get new revisions. | met | `packages.test.ts` "a published package does not change when requirements get new revisions", "a published version is immutable"; `packages.test.tsx` "LibraryProvider.apply() rejects a change to a published package version and writes nothing" (test names as of 0.13, where locking became publishing). |
| A14 | A full JSON backup can be restored in an empty browser without loss of revision comments or relations. | met | `e2e/authoring.spec.ts` "author, publish, revise, compare, package, publish package, export and restore in an empty browser" (new browser context); "a restored backup shows its requirements after reload and opens a requirement"; `import-export.test.tsx` "imports backup-full.json into an empty library after explicit confirmation". |
| A15 | Export → import into an empty browser → new export produces a byte-identical file. | met | `e2e/import-export.spec.ts` (byte-identical export of `backup-full.json`); `e2e/authoring.spec.ts` main flow (identical except the header `createdAt` export timestamp); `export.test.ts` "all valid fixtures are already in canonical form". |
| A16 | Invalid JSON, broken references and conflicts stop the import without partial data loss. | met | `import.test.ts` "corrupt and partial files" block, "does not mutate an existing library on failure"; `storage.test.ts` "atomicity" block (single Dexie transaction in `src/storage/indexeddb/repository.ts:85`); `e2e/import-export.spec.ts` "an invalid file shows errors and leaves the library unchanged". |
| A17 | The app works under a CSP without `unsafe-eval`. | met | CSP meta in `index.html:5` (`script-src 'self'`, no `unsafe-eval`); precompiled Ajv standalone validators; `e2e/smoke.spec.ts` "built JavaScript contains no eval or new Function" and CSP-violation watcher in every e2e test. |
| A18 | The validator does not change imported values; JSON Schema and generated TypeScript types match. | met | `schema.test.ts` "validator does not mutate input", "precompiled validator matches runtime Ajv"; types generated from the schemas by `scripts/generate.ts` (json-schema-to-typescript) on every build, checked by `tsc -b`. |
| A19 | The same test set gives consistent results in the app and in any GitHub Actions validation. | met | `validate-files.test.ts` "validate-files gives the same schema result as the app validator", "reports the same domain issues as validateDomain"; `.github/workflows/ci.yml` runs `validate:files`; `docs/data-repo-ci.md`. |
| A20 | Per-subject export does not duplicate requirements and has a documented manifest/file structure. | partly | File structure and manifest are documented (`docs/export.md`, `docs/data-model.md`, `schemas/manifest.schema.json`). The export itself is not implemented: spec.md places per-subject export after the MVP. |
| A21 | No requirement data leaves the browser without explicit user action. | met | No `fetch`/XHR/beacon in `src/`; CSP `connect-src 'self'`; foreign-request watcher in `e2e/smoke.spec.ts` and through the whole main flow in `e2e/authoring.spec.ts`; downloads only on button click. |
| A22 | Local use is independent of GitHub. | met | No GitHub code or requests in `src/`; whole main flow runs offline against `vite preview` in `e2e/authoring.spec.ts`. |
| A23 | Every UI string exists in `en` and `nb-NO`; a missing `nb-NO` key fails the build. Switching language changes the UI without changing data or exports. | met | `nb-NO` packs typed as `{ readonly [K in keyof typeof en]: string }` (e.g. `src/i18n/sections/ui.nb-NO.ts:3`), so `npm run build` (`tsc -b`) fails on a missing key; `i18n.test.ts` "nb-NO has exactly the same keys as en", "placeholders match"; `import-i18n.test.ts`; `e2e/authoring.spec.ts` "the language choice survives a reload and does not change library data". |

## Binding Principles

| # | Principle | Status | Evidence |
| --- | --- | --- | --- |
| P1 | No installation or administrator rights. | met | Static site on GitHub Pages; see A1. |
| P2 | No login for local use. | met | No auth code; author is free text in Settings (`localStorage` `reqlib.author`). |
| P3 | Static hosting serves only HTML/CSS/JS; no requirement data is sent to the host. | met | See A21; CSP `connect-src 'self'` and no network calls in `src/`. |
| P4 | IndexedDB is the working store with automatic local saving; it is not a backup. | partly | All actions are written to IndexedDB immediately and atomically (`src/storage/indexeddb/repository.ts`). Draft text is saved with an explicit "Save draft" button rather than on every keystroke; unsaved edits trigger a close-tab warning and block publishing (added in this review, `requirements-flow.test.tsx`). Storage status and "not a backup" warning: `app.test.tsx` "storage status", `import-export.test.tsx` "persistent storage". |
| P5 | JSON is the portable format; history and revision comments travel with each requirement. | met | See A11, A14, A15. |
| P6 | GitHub is optional. | met | See A22. |
| P7 | Published requirement versions and locked package versions cannot be overwritten. | met | See A12, A13. Import is the only path that replaces data and treats such changes as conflicts (A6). |
| P8 | Business logic, file validation and storage adapters are separate from the UI. | met | `src/modules/` (pure domain operations returning change sets), `src/core/validation/`, `src/import-export/`, `src/storage/`; UI in `src/ui/` calls only `apply()`/repository interfaces. Domain logic is unit-tested without React. |
| P9 | JSON Schema 2020-12 is the single contract; no parallel Zod schemas. | met | `schemas/*.schema.json`; types and validators generated from them; no Zod dependency in `package.json`. |
| P10 | English source language; all user-facing strings from language packs. | met | `src/i18n/`; see A23. Stored enum values are language-neutral (`components.test.tsx` "translates status and obligation values"). |

## Summary

- Acceptance criteria: **22 met, 1 partly (A20, deferred by scope), 0 not met.**
- Binding principles: **9 met, 1 partly (P4, explicit draft save), 0 not met.**

## Changes Made in This Review

1. `LibraryProvider.apply()` is the single enforcement point for in-app writes: `validateChange()` checks history immutability, then JSON Schema (Ajv) on the resulting document, then domain rules. Duplicate guards in the requirements and packages modules were removed; the IndexedDB guard stays as defence in depth.
2. Ajv validators and the import pipeline are loaded on demand. Initial JavaScript went from 636 kB (160 kB gzip) to 499 kB (145 kB gzip).
3. New e2e tests: main authoring flow through restore in a new browser context with a foreign-request/CSP watcher; restore `backup-full.json` → reload → open NFK-SD-0001; language persistence; imported HTML/`javascript:` text is rendered as plain text.
4. Draft safety: publishing is disabled while the draft editor has unsaved changes, and closing the tab warns.
5. i18n cleanup: unused scaffold keys removed, wrong "create a library in Settings" hint fixed, consistent Norwegian terms ("komplett sikkerhetskopi", "Kravpakker").
6. Test that the generated config equals `config.md`.

## Open Points

- **Per-subject export (A20):** after MVP by scope; manifest and file layout are documented and schema-checked.
- **Draft autosave (P4):** explicit "Save draft" is kept deliberately (see spec.md 0.9); unsaved edits are protected on tab close and before publishing but not on in-app navigation.
- **CSP via meta tag:** GitHub Pages cannot set headers, so `frame-ancestors` cannot be enforced; `style-src 'unsafe-inline'` is kept for inline style attributes. Neither allows script execution.
- **Bundle:** the remaining initial bundle is mostly React DOM and Dexie; further splitting would need route-level lazy loading, which is not needed for the MVP.
- **Lint warnings:** three pre-existing oxlint warnings (React compiler hints in `author.ts`, `LibraryProvider.tsx` and a test); lint exits 0.
