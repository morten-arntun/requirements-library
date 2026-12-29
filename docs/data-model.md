# Data Model

The data model combines two standards:

- **ReqIF** ([OMG ReqIF 1.2](https://www.omg.org/spec/ReqIF/1.2/PDF/)) supplies the *concepts*: identifiable requirement objects, hierarchical specifications, typed relations, an exchange header and `lastChange` timestamps.
- **JSON Schema Draft 2020-12** ([json-schema.org](https://json-schema.org/draft/2020-12)) supplies the *contract*: structure, types, formats, conditional rules and reuse via `$defs`/`$ref`.

ReqIF is used as a conceptual reference, not as the file format. Our files are plain JSON, but every entity maps cleanly onto a ReqIF element so that a ReqIF adapter can be built later (see the mapping section at the end).

## Design Principles

1. **Identity is separate from content** (ReqIF `SpecObject`). A `Requirement` holds only identity, classification and lifecycle. All wording lives in immutable `RequirementVersion` records.
2. **Specifications reference, never own** (ReqIF `Specification`/`SpecHierarchy`). A `PackageVersion` is an ordered tree of references to exact requirement versions. Requirements exist independently of packages.
3. **Relations are first-class objects** (ReqIF `SpecRelation`), with source, target and type. Stored and round-tripped in the MVP; no UI until after the MVP.
4. **Every exchange file has a header** (ReqIF `REQ-IF-HEADER`) stating what it is, who created it and whether it is redacted.
5. **Fixed, typed fields instead of a dynamic attribute system.** ReqIF's `SpecType`/`AttributeDefinition` machinery is not adopted. Each fixed field maps to a recommended ReqIF attribute name instead.
6. **No derived data is stored.** "Current published version" and "active draft" are computed from the versions, not stored as pointers, so they can never disagree with the history. The one exception is `nextSequenceNumber`, which is stored because codes must never be reused.
7. **Schema for structure, domain checks for meaning.** JSON Schema enforces shape, types, formats and per-object conditional rules. Cross-object rules (references, history, uniqueness, immutability) are domain checks.

## Formatting Conventions

These apply to every stored and exported file:

| Topic | Rule |
| --- | --- |
| Encoding | UTF-8 without BOM, LF line endings, final newline |
| Indentation | 2 spaces, no tabs |
| Property names | `camelCase`, English |
| Property order | Fixed order as defined in the schemas (identity first, then content, then timestamps) |
| Array order | Sorted for deterministic output: by `code` where present, otherwise by `id`; versions by `requirementId`, then `versionNumber`; package tree items keep their user-defined order |
| Identifiers | UUID (RFC 9562), lowercase, `format: "uuid"` |
| Timestamps | ISO 8601 / RFC 3339 in UTC with `Z`, second precision, e.g. `2026-12-27T19:08:00Z`, `format: "date-time"`. The UI shows only `YYYY-MM-DD` |
| Enum values | Lowercase English, language-neutral (`shall`, `draft`, `withdrawn`). Labels are translated in language packs |
| Text | Plain text, `\n` for line breaks, no HTML/Markdown interpreted. No leading/trailing whitespace on single-line fields |
| Optional fields | Omitted when empty. No `null` values and no empty strings |
| Unknown properties | Rejected (`unevaluatedProperties: false`) |
| Text length limits | Enforced by domain checks using `config.md`, not hard-coded in the schemas, so limits can change without a schema version change |

## Entities

### Library

The root object, one per library (ReqIF `ReqIFContent` owner).

| Field | Type | Req. | Notes |
| --- | --- | --- | --- |
| `id` | uuid | yes | Permanent |
| `name` | string | yes | Single line |
| `prefix` | string | yes | `^[A-Z][A-Z0-9]{1,9}$`, e.g. `NFK`. Set by an administrator |
| `description` | string | no | |
| `createdAt` | date-time | yes | |
| `lastChange` | date-time | yes | ReqIF `lastChange` |

### Category

Subject areas and categories share one type. A subject area is a category without `parentId`, and only subject areas have `subjectPrefix` and `nextSequenceNumber`.

| Field | Type | Req. | Notes |
| --- | --- | --- | --- |
| `id` | uuid | yes | |
| `name` | string | yes | User data, not translated |
| `parentId` | uuid | no | Absent = subject area |
| `subjectPrefix` | string | subject areas only | `^[A-Z0-9]{1,10}$`: letters and/or digits, e.g. `SD`, or an NS 3451 building element code such as `360` or `3601`. Unique in the library |
| `nextSequenceNumber` | integer ≥ 1 | subject areas only | Next number to assign. Never decreases |
| `description` | string | no | |
| `lastChange` | date-time | yes | |

JSON Schema rule: `if` `parentId` is absent `then` `subjectPrefix` and `nextSequenceNumber` are required, `else` both are forbidden.

### Requirement

Identity and lifecycle only (ReqIF `SpecObject`).

| Field | Type | Req. | Notes |
| --- | --- | --- | --- |
| `id` | uuid | yes | Permanent |
| `code` | string | after first publication | `^[A-Z][A-Z0-9]{1,9}-[A-Z0-9]{1,10}-[0-9]{4,}$`, e.g. `NFK-SD-0042` or `NFK-360-0042`. Never changes |
| `primarySubjectAreaId` | uuid | yes | Must be a top-level category |
| `categoryIds` | uuid[] | no | Unique items, sorted. Additional categories for search |
| `lifecycle` | `LifecycleEvent[]` | no | Ordered withdraw/reactivate history, see below. Empty or absent = active |
| `createdAt` | date-time | yes | |
| `lastChange` | date-time | yes | |

The lifecycle status is the `status` of the last `lifecycle` event, or `active` if there are none. Storing the events rather than a status field keeps the full withdraw/reactivate history with comments.

**LifecycleEvent:** `status` (`withdrawn` / `active`), `comment` (required, non-empty), `author`, `at` (date-time).

### RequirementVersion

The content of a requirement at one point in time (ReqIF `AttributeValue`s on a `SpecObject`, versioned).

| Field | Type | Req. | Notes |
| --- | --- | --- | --- |
| `id` | uuid | yes | Referenced by packages |
| `requirementId` | uuid | yes | |
| `versionNumber` | integer ≥ 1 | yes | Consecutive per requirement |
| `status` | `draft` / `published` | yes | |
| `title` | string | yes | Single line |
| `text` | string | yes | Multi-line plain text. Published versions require non-whitespace prose independent of references, titles and blocks. |
| `obligation` | `shall` / `should` | yes | |
| `verificationMethod` | enum | no | One planned method per revision: `inspection`, `analysis`, `demonstration`, `test` or `document_review`. Omit when unspecified. Not a result or approval. |
| `sourceReference` | string | no | Free text or URL |
| `author` | `Author` | yes | See below |
| `revisionComment` | string | when published | Non-empty |
| `createdAt` | date-time | yes | |
| `publishedAt` | date-time | when published | |
| `lastChange` | date-time | yes | Equals `publishedAt` once published |

JSON Schema rule: `if` `status` is `published` `then` `revisionComment` (with `minLength: 1`) and `publishedAt` are required, `else` `publishedAt` is forbidden.

**Author:** `name` (optional) and `title` (optional), with `anyOf` requiring at least one. Anonymised exports drop `name` and keep `title`.

#### Supplementary content blocks

Format 1.3 supports tables. Format 1.4 adds `illustration` blocks (static SVG). For tables, use optional string `headings` and one or more rectangular `rows` of strings. Publication requires at least one non-blank data cell. Apply the [migration contract](#versioning-and-migration). A requirement version may have an ordered `contentBlocks` array. Missing and empty mean no blocks; omit empty arrays on export. No existing text-only requirement needs a new revision or classification.

Each block has a stable `id` (UUID, unique within the version), a `type` (`table` or `illustration`), type-specific content, a single-line `title` (the table or figure name), and an independent `role`. Preserve IDs for continuing blocks across revisions. The role is distinct from subject classification and from the parent obligation:

| Stored role | Meaning |
| --- | --- |
| `normative` | Defines how to satisfy the parent requirement. Inherits its `shall` or `should`; a recommendation does not become mandatory. |
| `informative` | Explains or illustrates the requirement without adding an obligation. |

Drafts may omit the title or role. Enforce non-blank titles and explicit roles for every published block in both the schema and publication workflow. Reject unknown roles. Preserve the ordered blocks, titles, roles and content in every JSON representation carrying that version, including frozen project files. Never persist generated captions or display numbers on the requirement.

An accepted illustration carries `format: "svg"`, `content` (the approved UTF-8 SVG as a JSON string, at most 262 144 characters) and `sanitizationVersion` (the policy version used at acceptance, independent of the file schema, currently `svg-static-1`). Require all three together. An optional single-line `altText` gives a short text alternative; the title is used when it is missing. Preserve them across revisions and snapshots. The version is provenance, not proof of safety. Apply [SVG checks](svg.md#json-and-history) in addition to schema validation.

Tables and SVG illustrations share the same versioned caption inputs:

- `captionMode`: `auto` (default if absent) or `custom`. Reject other values. Missing and explicit `auto` are equivalent for comparison.
- `captionText`: author-supplied wording only, not the assembled caption. Omit in automatic mode. In custom mode a draft may omit it; require non-blank plain text for publication and published imports. Treat whitespace-only draft input as missing.

Preserve the mode and any custom wording in backups, sharing exports and frozen versions. Keep figure captions outside the SVG. Never derive wording from the filename or embedded SVG metadata. Replacing an SVG in a draft preserves the block's name, role and caption inputs.

Store every pasted heading and cell as an editable JSON string. Use the displayed clipboard text, including for formula results, not underlying numeric values or date serials. Do not infer types or convert values based on spreadsheet, browser or application locale. Preserve leading and trailing zeros, separators, spacing, Unicode, embedded line breaks and empty cells. Never evaluate clipboard content, load external resources or retain formula metadata, macros, HTML, styling or workbook references. Apply the same validation, revision and snapshot rules as for manually entered tables.

#### Block references

In the first block-capable format, an optional ordered `blockReferences` array on the requirement version holds insertions such as `{"offset": 3, "blockId": "7da88100-5750-4e91-8096-58885cb1a721"}`. In the text “Se .”, offset 3 inserts the label before the full stop, for example “Se Figur 2.”. Offsets count Unicode code points from zero in the exact stored text, before any insertions. Accept only integers from zero through the text length in ascending order, preserving array order for ties.

Resolve each UUID to exactly one block in this version. Reject invalid offsets and dangling or cross-version targets. Never parse ordinary phrases such as “Tabell 4” as references. Missing or empty arrays mean no references. Preserve text, references and ordered blocks together in all JSON representations, including frozen snapshots. Never write generated labels back into the wording.

#### Derived requirement state

Derived, not stored:
- **Current published version** = the published version with the highest `versionNumber`.
- **Active draft** = the version with `status: draft`. At most one per requirement (domain check).

### Package

Identity of a requirement package (ReqIF `Specification` identity).

| Field | Type | Req. | Notes |
| --- | --- | --- | --- |
| `id` | uuid | yes | |
| `code` | string | yes | `^[A-Z0-9][A-Z0-9_-]{0,31}$` (capital letters, digits, hyphen and underscore, e.g. `TENDER_2027-01`), unique in the library |
| `name` | string | yes | |
| `description` | string | no | |
| `createdAt` | date-time | yes | |
| `lastChange` | date-time | yes | |

### PackageVersion

A versioned, hierarchical list of exact requirement versions (ReqIF `Specification` + `SpecHierarchy`).

| Field | Type | Req. | Notes |
| --- | --- | --- | --- |
| `id` | uuid | yes | |
| `packageId` | uuid | yes | |
| `versionNumber` | integer ≥ 1 | yes | Consecutive per package |
| `status` | `draft` / `published` | yes | Since 1.1 (was `draft` / `locked` in 1.0) |
| `items` | `PackageNode[]` | yes | Ordered tree, may be empty in a draft; a published version is never empty |
| `author` | `Author` | yes | |
| `revisionComment` | string | when published | Non-empty |
| `createdAt` | date-time | yes | |
| `publishedAt` | date-time | when published | Forbidden on drafts. Was `lockedAt` in 1.0 |
| `lastChange` | date-time | yes | Equals `publishedAt` when published |

Package versions are versioned like requirements (see `projects.md`, "Changes to Requirement Packages"): at most one draft per package, publishing requires a revision comment and makes the version immutable, "Create revision" copies the latest published version into a new draft, and a draft can be discarded when a published version exists. A published package version used by a published project baseline can never be deleted.

**PackageNode** is one of two kinds, selected with `kind` (JSON Schema `oneOf` with a `const` discriminator):

- **Section:** `kind: "section"`, `title`, `children` (`PackageNode[]`). Defined recursively with `$ref`. Maximum depth 3 (domain check).
- **Requirement reference:** `kind: "requirement"`, `requirementVersionId`.

Unlike ReqIF, where every `SpecHierarchy` node points to a `SpecObject`, sections here are plain headings. A ReqIF adapter exports them as heading objects (`ReqIF.ChapterName`).

### Relation (stored in MVP, no UI yet)

A directed link between two requirements (ReqIF `SpecRelation`).

| Field | Type | Req. | Notes |
| --- | --- | --- | --- |
| `id` | uuid | yes | |
| `type` | `refines` / `dependsOn` / `conflictsWith` / `replaces` | yes | |
| `sourceRequirementId` | uuid | yes | |
| `targetRequirementId` | uuid | yes | Must differ from source |
| `comment` | string | no | |
| `createdAt` | date-time | yes | |
| `lastChange` | date-time | yes | |

Relations point to requirements, not versions, like ReqIF. Packages and project baselines are the only objects that pin exact versions.

### Project (since 1.1)

A building project. Identity only; content lives in its baselines. See `projects.md`.

| Field | Type | Req. | Notes |
| --- | --- | --- | --- |
| `id` | uuid | yes | |
| `code` | string | yes | `^[A-Z0-9][A-Z0-9_-]{0,31}$`, unique in the library, e.g. `P-2027-014` |
| `name` | string | yes | |
| `description` | string | no | |
| `createdAt` | date-time | yes | |
| `lastChange` | date-time | yes | |

### ProjectBaseline (since 1.1)

One version of a project's requirement set (like a ReqIF baseline). Immutable once published.

| Field | Type | Req. | Notes |
| --- | --- | --- | --- |
| `id` | uuid | yes | |
| `projectId` | uuid | yes | |
| `versionNumber` | integer ≥ 1 | yes | Consecutive per project |
| `status` | `draft` / `published` | yes | At most one draft per project, and it is the latest |
| `packageVersionIds` | uuid[] | yes | Exact **published** package versions taken into use |
| `entries` | `ProjectEntry[]` | yes | One per requirement |
| `items` | `ReviewItem[]` | yes | Change review items; kept after publishing as history |
| `author` | `Author` | yes | |
| `revisionComment` | string | when published | Non-empty |
| `createdAt` | date-time | yes | |
| `publishedAt` | date-time | when published | Forbidden on drafts |
| `lastChange` | date-time | yes | Equals `publishedAt` when published |

**ProjectEntry:** `requirementId`, `requirementVersionId` (a published version of that requirement), `sourcePackageVersionIds` (uuid[]), optional `deviation` (`text`, `comment`, `author`, `at`; all required).

**ReviewItem:** `id`, `type` (`updated` / `added` / `removed` / `withdrawn` / `deviationOnly`), `requirementId`, optional `fromVersionId`, `toVersionId`, `decision` (`accept` / `reject` / `deviation`), `chosenVersionId`, `deviationText`, `comment`, `author`, `decidedAt`. If `decision` is present, `comment`, `author` and `decidedAt` are required; `decision: "deviation"` also requires `deviationText`. In a published baseline every item has a decision (schema and domain check).

## Requirement Codes

- Format: `<libraryPrefix>-<subjectPrefix>-<sequenceNumber>` with at least four digits, e.g. `NFK-SD-0042`.
- Each subject area has its own sequence. The number is assigned automatically **at first publication**; drafts that were never published have no code and can be deleted without leaving gaps.
- Library prefix and subject prefixes are defined by an administrator in the library settings. There is no login; "administrator" here means whoever changes the settings, and the change requires explicit confirmation.
- A changed prefix applies only to new codes. Published codes are permanent and never change, not even when the primary subject area or a prefix changes.
- Codes are never reused, including for withdrawn requirements.
- On import, code and UUID are kept. A code that collides with a different requirement (different UUID) is a blocking error. Import from a library with a different prefix is allowed; codes are kept unchanged so that requirements can be shared between organisations.

## Requirement Text

Requirement text and revision comments are **plain text** with line breaks in the MVP. No Markdown or HTML is interpreted. Comparison is done at word/line level on plain text. Requirement content is never translated by the app; language packs apply only to the UI.

## File Types

All exchange files share one envelope: `schemaVersion`, `header`, then content.

```json
{
  "schemaVersion": "1.3",
  "header": {
    "fileType": "backup",
    "createdAt": "2026-12-27T19:08:00Z",
    "generator": { "name": "requirements-library", "version": "0.1.0" },
    "libraryId": "550e8400-e29b-41d4-a716-446655440000",
    "title": "OT requirements library",
    "redacted": false
  }
}
```

**Header** (ReqIF `REQ-IF-HEADER`): `fileType` (`backup` / `sharing` / `subject` / `package` / `project` / `manifest`), `createdAt`, `generator` (`name`, `version`; ReqIF `REQ-IF-TOOL-ID`), `libraryId`, `title`, optional `comment`, `redacted` (boolean), `redactedFields` (required and non-empty if `redacted` is `true`; values `author.name`, `sourceReference`), and for project files `readOnly` (`true`) and `contentHash` (`sha256:<64 hex>`), both required there and optional elsewhere.

| `fileType` | Contents | Valid as restore |
| --- | --- | --- |
| `backup` | `library`, `categories`, `requirements`, `requirementVersions`, `packages`, `packageVersions`, `relations`, `projects`, `projectBaselines` | yes (`redacted` must be `false`) |
| `sharing` | Same as backup, with redaction applied | no, warning on import |
| `subject` | `library`, the subject area and its subcategories, its requirements and their versions, relations whose source is in the file | no, only as part of a set |
| `package` | `library`, one package and its package versions | no, only as part of a set |
| `project` | `library`, `categories`, `requirements`, `requirementVersions`, `packages`, `packageVersions`, exactly one project in `projects`, its exported baseline(s) in `projectBaselines`; only referenced data, no `relations` | no; import refuses it, it is opened read-only in the project module |
| `manifest` | `library` and `files[]` with `path`, `fileType` (`subject`/`package`) and `checksum` (`sha256:<hex>`) | together with its files |

`fileType` selects the content schema with `if`/`then`, so one entry schema (`document.schema.json`) validates every file type.

### Project File

Exported from one published baseline (`exportProjectFile`), optionally with all earlier published baselines of the project. It contains the project, the baseline(s), their package versions and packages, every requirement version referenced by entries, review items and package trees, those requirements, and the categories they use (with parents). The library description, relations and other projects are left out. The same redaction options as the sharing export apply (also to baseline, decision and deviation authors).

`header.contentHash` is `sha256:` over the canonical serialization (same key order, sorting and formatting as every export) of the whole document with `contentHash` removed. When a project file is opened, the hash is recalculated (`verifyProjectFile`); a mismatch is shown as "Modified outside the app". File name: `<project code>-baseline-<n>-YYYY-MM-DD.json`.

### Complete Backup Example

```json
{
  "schemaVersion": "1.3",
  "header": {
    "fileType": "backup",
    "createdAt": "2026-12-27T19:08:00Z",
    "generator": { "name": "requirements-library", "version": "0.1.0" },
    "libraryId": "550e8400-e29b-41d4-a716-446655440000",
    "title": "OT requirements library",
    "redacted": false
  },
  "library": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "OT requirements library",
    "prefix": "NFK",
    "createdAt": "2026-12-27T18:00:00Z",
    "lastChange": "2026-12-27T18:00:00Z"
  },
  "categories": [
    {
      "id": "0b9e7c2a-6f4d-4f43-9d5e-2a1c3b4d5e6f",
      "name": "Building automation",
      "subjectPrefix": "SD",
      "nextSequenceNumber": 2,
      "lastChange": "2026-12-27T18:05:00Z"
    }
  ],
  "requirements": [
    {
      "id": "7c1d2e3f-4a5b-4c6d-8e9f-0a1b2c3d4e5f",
      "code": "NFK-SD-0001",
      "primarySubjectAreaId": "0b9e7c2a-6f4d-4f43-9d5e-2a1c3b4d5e6f",
      "createdAt": "2026-12-27T18:10:00Z",
      "lastChange": "2026-12-27T18:20:00Z"
    }
  ],
  "requirementVersions": [
    {
      "id": "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
      "requirementId": "7c1d2e3f-4a5b-4c6d-8e9f-0a1b2c3d4e5f",
      "versionNumber": 1,
      "status": "published",
      "title": "BACnet device instance numbers",
      "text": "Each BACnet device shall have a device instance number that is unique across the site.",
      "obligation": "shall",
      "sourceReference": "Building automation installation spec, ch. 4.2",
      "author": { "name": "Morten", "title": "BMS engineer" },
      "revisionComment": "First publication",
      "createdAt": "2026-12-27T18:10:00Z",
      "publishedAt": "2026-12-27T18:20:00Z",
      "lastChange": "2026-12-27T18:20:00Z"
    }
  ],
  "packages": [],
  "packageVersions": [],
  "relations": [],
  "projects": [],
  "projectBaselines": []
}
```

## Schema Files

```text
schemas/
  document.schema.json          # Entry point: envelope + header, selects content by fileType
  common.schema.json            # $defs: uuid, dateTime, singleLine, plainText, prefix, code, projectCode, contentHash, author
  library.schema.json
  category.schema.json
  requirement.schema.json       # incl. LifecycleEvent
  requirement-version.schema.json
  package.schema.json
  package-version.schema.json   # incl. recursive PackageNode
  relation.schema.json
  project.schema.json
  project-baseline.schema.json  # incl. ProjectEntry, ProjectDeviation, ReviewItem
  manifest.schema.json
  config.schema.json            # For the JSON block in config.md
```

Schema conventions:

- Every file starts with `"$schema": "https://json-schema.org/draft/2020-12/schema"` and a stable `$id` under `https://reqlib.invalid/schemas/1.3/` (one `BASE` constant in `scripts/generate.ts`). The `.invalid` domain is reserved and never resolves, which makes it obvious that schemas are only loaded locally.
- Shared definitions live in `common.schema.json` `$defs` and are used through `$ref`. No copy-pasted definitions.
- Objects use `unevaluatedProperties: false`, which also works correctly with `allOf`/`if`/`then`.
- Conditional rules use `if`/`then`/`else`, `dependentRequired` and `oneOf` with `const` discriminators.
- Arrays of IDs use `uniqueItems: true`.
- Each property has a `description` so that generated TypeScript types are documented.
- `format: "uuid"` and `format: "date-time"` are enforced as assertions through `ajv-formats`, not just annotations.
- `schemaVersion` is `const: "1.3"` in this schema version. A new file format version gets a new `$id` path and an explicit migration.

## Versioning and Migration

### Permanent compatibility contract

Use the file's `schemaVersion` to select the format, not the specification revision, application build (`header.generator.version`), IndexedDB version or engineering revision. An application-only update must not trigger a schema notice. New library exports use the current format. Opening a read-only project file is not a library import and must not rewrite the file or replace its original integrity evidence.

Maintain an ordered list of supported formats and explicit transitions, bundled with the app. For each new format retain the source schema and fixtures, define a pure, deterministic migration from its predecessor (even for additive changes), and provide a localised change entry and [automated release checks](acceptance.md#schema-compatibility-and-migration). Each entry identifies source and target, title, new functionality, format changes, data impact and any required review. Keep this catalogue in the application, not in exported user data. Use transition order, not string or decimal sorting.

The browser importer and file validator must use the same migration and validation rules. Reuse applicable transformations for transactional IndexedDB upgrades, without coupling store numbers to file versions. An upgrade failure must leave the prior store intact.

Migration changes representation only. Preserve IDs, codes, wording, obligations, authors, notes, timestamps, revision numbers, lifecycle history, relations, exact package references, frozen baseline contents and deviations. Never publish a draft, create an engineering revision, substitute newer versions, undo redaction or silently discard unknown content. Stop if a lossless mapping is unavailable. Treat missing and empty optional fields as equivalent for conflict checks only where the format explicitly defines that equivalence.

### Implementation baseline: format 1.3

The current file format is **1.3**. Browser import and CLI validation check the original and every target against precompiled schemas. Archived contracts live in `schemas/1.0/`, `schemas/1.1/` and `schemas/1.2/`. Open 1.1 and 1.2 read-only projects against their original contract and hash. No storage rewrite or engineering revision is needed for absent optional methods or blocks.

| From → to | Changes |
| --- | --- |
| 1.0 → 1.1 | Package versions: `status: "locked"` becomes `"published"`, `lockedAt` becomes `publishedAt` (same key position). Backup and sharing files get empty `projects` and `projectBaselines`. `schemaVersion` becomes `"1.1"`. |
| 1.1 → 1.2 | Adds optional verification classification. Change only the format version; never infer a method from existing wording. |
| 1.2 → 1.3 | Adds optional tables and references. Change only the format version; no synthetic blocks, roles or revisions. |

The IndexedDB store is migrated the same way when the app opens it: Dexie version 1 (file format 1.0) is upgraded to version 2, which converts stored package versions with the same function and adds the tables `projects` (index `code`) and `projectBaselines` (indexes `projectId`, `[projectId+versionNumber]`). Test fixtures in 1.0 format are kept in `tests/fixtures/legacy-1.0/`.

## Configuration (`config.md`)

Limits are kept in `config.md` in the repository, as a JSON code block validated against `config.schema.json` and read at build time. Changes require a new build and deployment. Defaults:

```json
{
  "maxImportFileSizeMB": 20,
  "maxImportObjects": 50000,
  "maxRequirementTextLength": 20000,
  "warnRequirementTextLength": 5000,
  "defaultLanguage": "nb-NO",
  "availableLanguages": ["nb-NO", "en"]
}
```

Dates are shown in the UI as `YYYY-MM-DD` (e.g. `2026-12-27`) in all languages and stored as ISO 8601 in JSON. The date format is fixed and not configurable.

## Domain Checks (Beyond JSON Schema)

1. All IDs are unique across the file and the library.
2. All references resolve: `parentId`, `primarySubjectAreaId`, `categoryIds`, `requirementId`, `packageId`, `requirementVersionId`, relation endpoints.
3. `primarySubjectAreaId` points to a top-level category; category trees have no cycles.
4. `versionNumber`s are consecutive from 1 per requirement, per package and per project (baselines).
5. At most one `draft` version per requirement, per package and per project, and it is the latest.
6. A requirement has a `code` if and only if it has at least one published version. The code's prefixes and number are consistent with its subject area at the time of publication, and the number is less than that subject area's `nextSequenceNumber` (only checked for codes with the local library prefix).
7. Codes, subject prefixes and package codes are unique.
8. Package nodes reference only `published` requirement versions; section depth ≤ 3; a requirement version appears at most once per package version.
9. Lifecycle events alternate (`withdrawn` → `active` → …), have comments, and are in chronological order.
10. Published objects (requirement versions, package versions, project baselines) are compared with the existing library on import; any difference is an attempt to change history and blocks the import.
11. Text lengths and object counts are within the `config.md` limits.
12. Project codes are unique. Baselines reference an existing project; `packageVersionIds` and `sourcePackageVersionIds` reference published package versions; entries and review items reference existing requirements, and entries reference a published version of the same requirement; one entry per requirement.
13. A published baseline has a revision comment, `lastChange` = `publishedAt` and no undecided review items. Every decision and every deviation has a comment; a `deviation` decision and an entry deviation have a deviation text.
14. Published baselines are never changed or deleted in the app; a package version used by a published baseline can never be deleted.

## Using JSON Schema and ReqIF Together

| Need | From JSON Schema | From ReqIF |
| --- | --- | --- |
| Stable identity | `format: "uuid"` | `SpecObject` identity separate from content |
| Change tracking | `format: "date-time"` | `lastChange` on every element |
| Document structure | Recursive `$ref` for `PackageNode` | `Specification` / `SpecHierarchy` tree |
| Links | `oneOf`/`enum` for relation types | `SpecRelation` with source/target/type |
| Exchange metadata | `if`/`then` on `fileType` | `REQ-IF-HEADER` (tool ID, creation time, title) |
| Attribute typing | Fixed typed properties | Not adopted: `SpecType` / `AttributeDefinition` |
| Rich text | Not adopted: plain text only | Not adopted: XHTML |
| Validation errors | Standard output with JSON Pointer paths | – |

### ReqIF Mapping (for a Later Adapter)

Attribute names follow the [prostep ivip ReqIF Implementation Guide](https://www.ps-ent-2023.de/fileadmin/prod-download/prostep-ivip_ImplementationGuide_ReqIF_V1-8.pdf).

| Our field | ReqIF element / attribute |
| --- | --- |
| `Requirement.id` | `SpecObject` `IDENTIFIER` |
| `Requirement.code` | `ReqIF.ForeignID` |
| `RequirementVersion.title` | `ReqIF.Name` |
| `RequirementVersion.text` | `ReqIF.Text` (plain text wrapped in XHTML `<div>`) |
| `RequirementVersion.versionNumber` | `ReqIF.ForeignRevision` |
| `RequirementVersion.revisionComment` | `ReqIF.ChangeDescription` |
| `RequirementVersion.author.name` | `ReqIF.ForeignCreatedBy` / `ReqIF.ForeignModifiedBy` |
| `RequirementVersion.createdAt` | `ReqIF.ForeignCreatedOn` |
| `lastChange` | `lastChange` |
| `primarySubjectAreaId`, `categoryIds` | `ReqIF.Category` (enumeration) |
| `obligation` | Enumeration attribute `obligation` |
| `verificationMethod` | Optional enumeration attribute `verificationMethod` |
| `sourceReference` | String attribute `sourceReference` |
| Withdrawn lifecycle | `ReqIF.ForeignDeleted` (boolean) |
| `Package` + published `PackageVersion` | `Specification` (`ReqIF.Name`, `ReqIF.Prefix`, `ReqIF.ForeignBaseline`) |
| Section node | `SpecHierarchy` → heading `SpecObject` with `ReqIF.ChapterName` |
| Requirement reference node | `SpecHierarchy` → `SpecObject` |
| `Relation` | `SpecRelation` with `SpecRelationType` per `type` |
| `header` | `REQ-IF-HEADER` |

A ReqIF export represents one published package version, with the exact requirement versions it references. Full ReqIF XML import/export is outside the MVP; any adapter is built and tested separately.
