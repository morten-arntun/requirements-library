# Specification: Overview and Scope

**Version:** 0.19

**Status:** Governing MVP specification  
**Language:** English for specification and code. The UI defaults to Norwegian Bokmål (`nb-NO`), with English selectable (set in `config.md`).

## Goals and Scope

Build a simple, modular requirements management app for personal use. It is opened via URL on a managed work PC without software installation, its own login or a database server. Requirements are processed locally in the browser. One logical requirements library is organised into several subject areas.

Prioritise simplicity, traceability, safe file handling and room for later extensions. Do not build SaaS, a professional forum or a central requirements hub in the MVP.

### Binding Principles

- No installation or administrator rights on the user's PC.
- No login for local use; an optional GitHub connection may later require authorisation.
- Static hosting serves only HTML/CSS/JavaScript; no requirement data is sent to the host.
- Production follows `main`. Follow the [pull request preview policy](pr-previews.md) for pre-merge testing on GitHub Pages. Publish only trusted builds and use only synthetic test data in previews.
- **Merge code only, never preview databases.** Preview data is disposable. Never transfer it to production or another PR. [Database separation](pr-previews.md#no-database-merges) applies even when a release changes the schema.
- **IndexedDB is the working store** with automatic local saving. It is not a backup.
- **JSON is the portable data, export and archive format.** Revision history and revision comments travel with each requirement, independent of Git.
- **GitHub is optional** for file history, backup and possible sharing; it is not needed for daily use.
- Published requirement versions, published package versions and published project baselines cannot be overwritten.
- **Supplementary content is versioned with the requirement.** Each published table or illustration has an explicit [classification](data-model.md#supplementary-content-blocks) and a [generated caption](export.md#generated-captions) wherever it is presented. A document number is not a permanent identifier.
- **Wording comes first.** Publication requires non-blank requirement prose. Render reorderable blocks after the text, never instead of it. Resolve [internal references](data-model.md#block-references) by stable block ID within the same revision.
- **Keep historical backups recoverable.** Only explicit complete backup restoration may [quarantine historical SVGs](svg.md#restore-quarantine) without changing their content. This exception never authorises rendering.
- **Schema compatibility is a permanent release requirement.** Import every explicitly supported earlier format without manual intermediate upgrades. Preserve engineering history, explain every intervening change before confirmation and reject unsupported or unsafe conversions without writing data. Every format release must meet the [migration contract](data-model.md#versioning-and-migration) and [release checks](acceptance.md#schema-compatibility-and-migration).
- Business logic, file validation and storage adapters are kept separate from the UI.
- **JSON Schema Draft 2020-12 is the authoritative contract for all stored and exchanged JSON data.** Use one schema source, not parallel Zod schemas.
- **English is the source language** for code, identifiers, schemas, comments, documentation and default UI text. All user-facing strings come from language packs (see `ui.md`).

## Security and Practical Constraints

- **SVG illustrations are untrusted input.** Apply the [static SVG policy](svg.md#static-profile) locally to paste, upload, JSON files and stored drawings. Never render an unchecked original or silently change approved content.

- No requirement data is sent to the app host or third-party analytics.
- Browser data can be deleted by IT policy, the user or the browser; regular file export is necessary.
- Static hosting, file download, IndexedDB and any service worker must work on the work PC.
- Do not assume direct write access to OneDrive/SharePoint or GitHub without permissions.
- One active working copy at a time. Do not build automatic merging of changes from different PCs.
- App code and requirement data live in separate repositories. The app repository (code, schemas, docs, test fixtures with made-up data) may be public. The data repository (backups and per-subject exports) is private unless the requirements are approved for public sharing. Real requirement data must never be committed to the app repository.
- Without login there is no verifiable identity or formal approval signature. The author field is free text and informational only.

## Scope and Development Order

**MVP:** Requirements register, categories and subject areas, drafts, published and withdrawn requirements, mandatory revision comments, history, comparison, packages with draft/published versions, IndexedDB, complete JSON import/export, sharing export with redaction, shared file validation, backup, and English UI with `nb-NO` language pack.

**After MVP:** Per-subject GitHub export and optional Octokit read access; then possibly secure write access, conflict detection and publishing status.

**Project module (0.13):** project baselines, change review and read-only project files under «Prosjekter», see `projects.md`.

**Out of scope for now:** SaaS, multi-tenancy, professional forum, public requirements hub, subscriptions, payment systems and advanced approval.

### Work Order for Perplexity CLI

1. Read this document and propose a minimal data model, JSON schema and implementation plan before coding.
2. Build the project skeleton, shared domain models, storage interface and i18n setup with `en` and `nb-NO` packs.
3. Define authoritative JSON Schema files (Draft 2020-12), generate TypeScript types and implement the validator, reference/history checks and safe complete JSON import/export **early**.
4. Implement IndexedDB with atomic updates.
5. Build the requirements register and subject areas.
6. Build the revision flow and version comparison.
7. Build packages with published, versioned references.
8. Build per-subject export, then any GitHub adapter as a separate delivery.
9. Run automated tests and report concrete results before each delivery is approved.

**Working rule:** Implement one bounded feature at a time. Do not introduce extra process logic or new infrastructure without a justified need and approval.

## Change Log

| Version | Date | Change |
| --- | --- | --- |
| 0.19 | 2026-12-29 | Roadmap step 10: paste and file selection of SVG figures in drafts with local review (Godkjent / Endret / Avvist), removal summary and required approval for modified drawings, replacement that keeps name, role and caption, optional `altText` (format 1.4, not yet released), figure captions, references, comparison and print. |
| 0.18 | 2026-12-29 | Roadmap step 9. File format 1.4: `illustration` blocks with `format`, `content` and `sanitizationVersion`; explicit 1.3 → 1.4 migration. Static SVG policy `svg-static-1` with documented limits, checked on every import, use and export; isolated image rendering; restore quarantine for published history only after separate confirmation; failing drawings block sharing, project and document exports. Paste and upload remain disabled. |
| 0.17 | 2026-12-29 | Roadmap step 8 ahead of step 7: table numbering across the chosen requirements, references inserted at the caret and shown inline («Tabell 1»), unresolved references shown, a package document view with requirement selection and browser print / Save as PDF without the app chrome. No file format change. |
| 0.16 | 2026-12-29 | Table editor: per-row and per-column move/remove buttons (empty rows/columns are removed at once, others after confirmation), a clearly marked heading row, and equal cell height across a row. Requirement editor: obligation, verification method and source reference grouped as «Requirement properties» above the content blocks; source reference spans the full width. URLs use readable codes (`#/requirement/NFK-SD-0001`, `#/package/<code>`, `#/project/<code>`); UUIDs remain the data identity and still resolve, and drafts without a code use the UUID. No file format change. |
| 0.15 | 2026-12-29 | Define the GitHub Pages PR preview method, trust requirements, storage namespaces, reviewer steps and cleanup checks. Documentation only; no deployment or JSON format change. |
| 0.14 | 2026-12-29 | Require schema compatibility, sequential migrations, localised upgrade notices and regression tests. Specify mandatory wording, ordered blocks, stable references, classification, caption modes, Excel paste, SVG sanitisation and restore quarantine. Specification only: no application or file format release. |
| 0.13 | 2026-12-28 | Foundation for the project module (`projects.md`). File format 1.1: package versions are `draft`/`published` (`lockedAt` → `publishedAt`), new `Project` and `ProjectBaseline` entities, backups and sharing files contain `projects` and `projectBaselines`, new read-only `project` file type with `readOnly` and `contentHash`. Explicit 1.0 → 1.1 migration on import and on opening the IndexedDB store; exports are always 1.1. New domain checks for projects and baselines. Packages: "Publish package version", "Create revision", "Discard draft", "Compare versions" and "In use by <project> (baseline n)" replace manual locking. Project module UI: menu item «Prosjekter» (`#/projects`, `#/project/<id>`) with project list, «Ta i bruk», «Endringer i biblioteket», change review with word diff and Godta/Avvis/Avvik, «Legg til avvik», «Publiser grunnlag», «Forkast utkast», «Eksporter prosjektfil» and a read-only viewer for project files with hash check. |
| 0.12 | 2026-12-28 | Package codes may contain underscores (`^[A-Z0-9][A-Z0-9_-]{0,31}$`), e.g. `ANBUD_2027-01`. Relaxed pattern, backward compatible. |
| 0.11 | 2026-12-28 | Settings split into tabs (Subject areas and categories, Library, Author). Subject areas shown as a searchable, scrollable list with one selected area edited at a time; categories as a collapsible tree with per-category actions behind a menu and subcategories at any depth. New subject areas are created in a dialog. Writes are queued and validated against the latest data; existing errors no longer block repairs. |
| 0.10 | 2026-12-28 | Subject prefixes may be digits only (1–10 letters and/or digits), so NS 3451 building element codes such as `360` or `3601` can be used, e.g. `NFK-360-0042`. Relaxed pattern, backward compatible; `schemaVersion` stays `1.0`. Categories can be chosen when creating a requirement. |
| 0.9 | 2026-12-27 | MVP implementation details: import merges by object ID (new, identical, changed; the file wins only for drafts and other non-historical objects; any change to a published or locked version, code, lifecycle history or a decreasing sequence number is a conflict that cancels the whole import; objects only in the browser are kept; a file from another library keeps the local library identity with a warning; the merged result is validated and written in one transaction). Every in-app write goes through one enforcement point that checks history immutability, JSON Schema and domain rules. Drafts are saved with an explicit "Save draft" action; publishing requires a saved draft and closing the tab with unsaved edits warns. The comment for a first publication is prefilled ("First publication") and editable. "Discard draft" exists only when a published version exists; otherwise the unpublished requirement is deleted. Locking an empty package version is rejected. In an anonymised sharing export an author without a title gets the translated title "Anonymous". Validators and the import pipeline are loaded on demand. Review results in `mvp-review.md`. |
| 0.8 | 2026-12-27 | Default UI language set to `nb-NO` with English selectable; `defaultLanguage` and `availableLanguages` in `config.md`. App code in a public repository, requirement data in a separate private repository. |
| 0.7 | 2026-12-27 | Data model rewritten on JSON Schema Draft 2020-12 and ReqIF 1.2. Added formatting conventions (encoding, ordering, timestamps, no nulls). Requirement holds identity and lifecycle only; current version and active draft are derived instead of stored as pointers. Withdraw/reactivate kept as lifecycle events. Package versions are an ordered tree of sections and requirement references (max depth 3). Relations stored and round-tripped without UI. Common file envelope with ReqIF-style header and `fileType`. New schema files `document`, `common`, `relation`, `manifest`. Domain check list and ReqIF field mapping added. |
| 0.6 | 2026-12-27 | Specification translated to English and split into `docs/` (replaces `specfolio.md`). English is the source language for code, schemas, documentation and default UI. Added localisation section with `en` source pack and `nb-NO` language pack, build-time key checking, English fallback and locally stored language choice. Added `defaultLanguage` to `config.md`. Stored enum values are language-neutral; only labels are translated. Validation errors shown via language packs. Example package file renamed to `bms-installation.json`. New acceptance criterion for language packs. |
| 0.5 | 2026-12-27 | Obligation level reduced to shall/should. Requirement codes per subject area (`NFK-SD-0042`), assigned at first publication; prefixes set by an administrator. Unpublished requirements can be deleted. Reactivation with comment. "Update all" in packages with confirmation. Import conflict cancels the import. Limits moved to `config.md`. Fixed date format `YYYY-MM-DD`. Author has name and title; sharing export can anonymise author and omit source references. Source reference is free text/URL. Hosting set to GitHub Pages. |
| 0.4 | 2026-12-27 | Added `draft`/`locked` status and lifecycle for package versions. Added `withdrawn` for requirements with withdrawal rules. At most one active draft per requirement, and rules for discarding drafts and deleting unpublished requirements. Subject areas defined as top-level categories. Format, assignment and import rules for requirement codes. Requirement text is plain text. New fields: obligation level, source reference, author. Concrete limits for file size, object count and text length. Simple conflict handling. MVP import source limited to complete JSON. Ajv chosen with precompiled validators for strict CSP; Hyperjump evaluation removed as a requirement. shadcn/ui made optional. New acceptance criteria for byte-identical round trip, CSP and package rules. |
| 0.3 | – | Governing MVP specification (starting point, in Norwegian). |
