# Project Module

**Status:** Approved. Implemented in 0.13 (foundation, domain module `src/modules/projects` and project UI under «Prosjekter»).

The project module lets the project department take the requirement packages a project needs, freeze them for that project, see what changed in the library later, and decide per requirement what the project does with each change. The result can be exported as a read-only project file.

The module is part of the same app and the same library (one IndexedDB store, included in complete backups). It is a separate menu item, «Prosjekter».

## Concepts

| Term | Meaning |
| --- | --- |
| **Project** | A building project, e.g. `P-2027-014 Nytt rådhus`. Identity only. |
| **Project baseline** | One immutable version of the project's requirement set: which package versions and which exact requirement versions apply, plus the project's decisions. Like a ReqIF baseline. |
| **Project entry** | One requirement in a baseline: the requirement version in force for the project and, if changed, the decision taken. |
| **Change review** | A draft baseline created when the library has newer package or requirement versions than the current baseline. Each change must be decided before the review can be published. |
| **Project file** | A read-only JSON export of one published baseline with everything needed to read it without the library. |

## Changes to Requirement Packages

Package versions are versioned exactly like requirements; they are no longer "locked" by hand.

1. A package version is a `draft` or `published`. Publishing requires a revision comment and makes the version immutable. "Lock package version" is replaced by "Publish package version".
2. A package can have at most one draft. "Create revision" copies the latest published version into a new draft.
3. Compare package versions: added, removed and updated requirement references between two versions, with both revision comments.
4. A package version is **locked for a project** when a project baseline takes it into use. This is shown as "In use by P-2027-014 (baseline 2)". It changes nothing in the package itself, since published versions are already immutable, but it means the version can never be deleted.
5. Existing data: stored `locked` package versions are migrated to `published` (`lockedAt` becomes `publishedAt`). See Data Model below.

## Workflow

### Start a project

1. «Nytt prosjekt»: code, name, optional description.
2. Choose one or more packages. For each package the latest **published** package version is offered.
3. «Ta i bruk» (requires a revision comment, e.g. "Tender basis") creates **baseline 1** as published. It contains one entry per requirement reference in the chosen package versions, each pinned to that exact requirement version. A requirement that appears in several packages gets one entry, listing all source packages.

### Check for updates

The project view always shows whether the library has moved on since the current baseline:

| Change type | Detected when |
| --- | --- |
| **Updated requirement** | A newer published version exists of a requirement in the baseline (directly, or via a newer package version). |
| **Added requirement** | A newer published version of a project package contains a requirement that is not in the baseline. |
| **Removed requirement** | A newer published version of a project package no longer contains a requirement that is in the baseline. |
| **Withdrawn requirement** | A requirement in the baseline has been withdrawn in the library. |

«Start endringsgjennomgang» creates a **draft baseline** (baseline n+1) with one open item per change. The draft refers to the newest published package versions.

### Process changes

Each open item gets one of three decisions, each with a mandatory comment, the author and a date:

| Decision | Updated requirement | Added requirement | Removed / withdrawn requirement |
| --- | --- | --- | --- |
| **Godta** (accept) | Entry moves to the new version | Entry is added | Entry is removed |
| **Avvis** (reject) | Entry keeps the old version | Entry is not added | Entry is kept on its current version |
| **Avvik** (deviation) | Entry keeps the version the user chooses (old or new), plus a project-specific deviation text that describes what applies instead | Entry is added with a deviation text | Entry is kept with a deviation text |

The comparison view shows old and new title and text side by side with the word diff (same as requirement comparison), both revision comments, and the source package.

When every item is decided, «Publiser baseline» (revision comment required) makes the baseline immutable. Only one draft baseline per project. A draft baseline can be discarded.

### Project page

The baseline selector and its actions (publish, add package, discard, export) stay above four tabs:

- **Oversikt**: key figures (packages, requirements, changes to decide, deviations, packages with a newer version), «Endringer i biblioteket» with «Start endringsgjennomgang», a search across all requirements of the baseline and one card per requirement package. A card opens the package with its own sections and each requirement as pinned in the baseline, with the «Vis» checkboxes, change and deviation badges and the deviation actions of a draft.
- **Endringer**: the change review in the «Gjennomgang» layout, one item at a time («Endring x av y»), with filters for requirement package, change type and code/text, and «Til avgjørelse» / «Avgjort». ← → or B N move; after a decision the next open item is shown. Starting a review opens this tab.
- **Kravmatrise**: requirements × requirement packages, filtered by package or by change, deviation, several packages or table/figure.
- **Grunnlag og historikk**: all baselines, the metadata of the selected one, the entries table and the decisions.

Requirement links in a project open the version the project uses. When the library has a newer version, the requirement page shows the pinned version with a notice, «Vis versjon n» and «Sammenlign n → m». Above the title, a path shows where you came from, «Prosjekter › <prosjekt> › <pakke eller fane> › <krav>», and each part is a link; the project page shows the same path. Going back to the page you came from uses the browser history, so Back is not doubled. The project marks such requirements and packages with «Nyere versjon n finnes», the same tag as in «Kravpakker».

Code: `src/ui/projects/ProjectOverview.tsx`, `ReviewPanel.tsx`, `ProjectMatrix.tsx`; per-package figures from `packageSummaries` in `src/modules/projects/queries.ts`.

### Deviations without library changes

A deviation can also be registered on any entry during a review, without a library change (e.g. the project has agreed a different trend interval with the client). It is recorded the same way: decision `deviation`, comment, deviation text.

### Export the project file

«Eksporter prosjektfil» on any published baseline downloads a self-contained, read-only JSON file (`fileType: "project"`):

- The project, the exported baseline (and optionally all earlier baselines), the package versions and the exact requirement versions it references, the requirements' codes, and the category names used. Nothing else from the library.
- Header `readOnly: true` and a `contentHash` (`sha256:` of the canonical content). The app recalculates the hash when opening the file and shows "Modified outside the app" if it does not match.
- Same redaction options as sharing export (anonymise authors, omit source references).
- File name `<project code>-baseline-<n>-YYYY-MM-DD.json`.

A browser cannot set a file's read-only attribute. "Read-only" therefore means: the app never edits a project file, can only open it in a viewer, and detects changes through the hash.

### Open a project file

«Åpne prosjektfil» (in the project module) shows a project file in a read-only viewer: baseline, entries with decisions and deviations, and the hash check result. It is never merged into the library.

## Data Model

New entities (all JSON Schema Draft 2020-12, same conventions as `data-model.md`):

**Project:** `id`, `code` (`^[A-Z0-9][A-Z0-9_-]{0,31}$`, unique), `name`, `description?`, `createdAt`, `lastChange`.

**ProjectBaseline:**
`id`, `projectId`, `versionNumber`, `status` (`draft`/`published`), `packageVersionIds` (exact, published), `entries`, `items` (change review items, draft only, kept after publishing as history), `author`, `revisionComment` (when published), `createdAt`, `publishedAt` (when published), `lastChange`.

**ProjectEntry:** `requirementId`, `requirementVersionId` (published), `sourcePackageVersionIds`, `deviation?` (`text`, `comment`, `author`, `at`).

**ReviewItem:** `id`, `type` (`updated`/`added`/`removed`/`withdrawn`/`deviationOnly`), `requirementId`, `fromVersionId?`, `toVersionId?`, `decision?` (`accept`/`reject`/`deviation`), `chosenVersionId?`, `deviationText?`, `comment?`, `author?`, `decidedAt?`.

**Package versions:** `status` becomes `draft`/`published`; `lockedAt` becomes `publishedAt`.

**File format:** `schemaVersion` becomes `1.1`. On import and on opening the existing IndexedDB store, 1.0 data is migrated explicitly (`locked` → `published`, `lockedAt` → `publishedAt`, empty `projects` and `projectBaselines`). Exports are always 1.1. Project files use `fileType: "project"`.

**Domain rules:** published baselines are immutable; entries reference only published requirement versions; package versions in a published baseline can never be deleted; a draft baseline cannot be published with undecided items; every decision and deviation has a comment; one draft baseline per project.

## Implementation Notes (0.13)

Decisions taken where this spec leaves room:

- **Draft entries are derived.** A draft's entries are always recomputed from the previous published baseline plus the decided items (change items first, then deviations); an undecided item leaves the entry as it was. Re-deciding an item therefore never accumulates side effects.
- **Updated offers the newest version.** An updated item points from the version in the baseline to the newest published library version, reached directly or through a newer published package version. Its source packages are the new package versions that contain it.
- **Type priority.** Withdrawn wins over removed and updated. Added skips withdrawn requirements. Taking into use includes withdrawn requirements (the dialog warns with a count); they then show up as withdrawn changes.
- **Decided changes are not reported again.** An updated change is suppressed when an earlier baseline already decided an update to the same or a newer version (also when it was rejected); a withdrawn change is suppressed after it was decided. Rejected additions and removals are not reported again because the draft moves to the new package versions.
- **Version choice for Avvik.** Defaults: the old version for updated, the new version for added, the current version for removed/withdrawn. The choice is limited to the item's old and new version and is stored explicitly in `chosenVersionId`.
- **Deviations.** Accept and Reject keep a deviation inherited from the previous baseline; Avvik replaces it. «Legg til avvik» on an entry without an item creates a decided `deviationOnly` item; «Opphev avvik» lifts an inherited deviation (a `deviationOnly` item decided `accept`). A requirement that already has a change item gets its deviation through that item.
- **Reviews without library changes** are allowed («Start gjennomgang uten endringer») for adding deviations or packages; publishing is refused if the draft changes nothing.
- **Author.** Taking into use, decisions, deviations and publishing require an author (Settings). The publisher becomes the baseline author, like package versions. Baseline 1 has no items.
- **Large baselines.** The entries table shows 100 rows at a time («Vis flere» / «Vis alle»), flat or grouped by package, with search; the review list scrolls and pages 150 items.
- **Open questions.** A draft is not refreshed when the library changes again during a review (discard and start again to pick up new changes). Accept keeps an inherited deviation rather than clearing it.

## Out of Scope (for now)

- Sending project files anywhere automatically; the user downloads and stores them (e.g. in the project's SharePoint).
- Approval workflows or signatures beyond the author field.
- Editing a requirement's text inside a project. A deviation describes what applies instead; the library requirement is not changed.
- Merging project files back into the library.

## Acceptance Criteria (additions)

- Package versions are published with a mandatory comment and cannot be changed afterwards; there is no manual lock.
- Existing backups with `locked` package versions import and are migrated to `published`.
- A project baseline pins exact package and requirement versions; later library changes do not alter it.
- Updated, added, removed and withdrawn requirements are detected and listed in a change review.
- Every review item requires accept, reject or deviation with a comment before the baseline can be published.
- Exported project files validate against the schema, contain only the referenced data, are marked read-only and carry a content hash; a modified file is detected when opened.
- Package versions used by a published baseline cannot be deleted and show which projects use them.
