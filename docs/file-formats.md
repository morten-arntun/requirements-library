# File Formats, Schema Files and Migration

Entities and their fields are in [data-model.md](data-model.md).

## File Types

All exchange files share one envelope: `schemaVersion`, `header`, then content.

```json
{
  "schemaVersion": "1.6",
  "header": {
    "fileType": "backup",
    "createdAt": "2026-12-27T19:08:00Z",
    "generator": { "name": "requirements-library", "version": "0.2.0" },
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
  "schemaVersion": "1.6",
  "header": {
    "fileType": "backup",
    "createdAt": "2026-12-27T19:08:00Z",
    "generator": { "name": "requirements-library", "version": "0.2.0" },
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

- Every file starts with `"$schema": "https://json-schema.org/draft/2020-12/schema"` and a stable `$id` under `https://reqlib.invalid/schemas/1.6/` (one `BASE` constant in `scripts/generate.ts`). The `.invalid` domain is reserved and never resolves, which makes it obvious that schemas are only loaded locally.
- Shared definitions live in `common.schema.json` `$defs` and are used through `$ref`. No copy-pasted definitions.
- Objects use `unevaluatedProperties: false`, which also works correctly with `allOf`/`if`/`then`.
- Conditional rules use `if`/`then`/`else`, `dependentRequired` and `oneOf` with `const` discriminators.
- Arrays of IDs use `uniqueItems: true`.
- Each property has a `description` so that generated TypeScript types are documented.
- `format: "uuid"` and `format: "date-time"` are enforced as assertions through `ajv-formats`, not just annotations.
- `schemaVersion` is `const: "1.6"` in the current schema. A new file format version gets a new `$id` path and an explicit migration.

## Versioning and Migration

### Permanent compatibility contract

Use the file's `schemaVersion` to select the format, not the specification revision, application build (`header.generator.version`), IndexedDB version or engineering revision. An application-only update must not trigger a schema notice. New library exports use the current format. Opening a read-only project file is not a library import and must not rewrite the file or replace its original integrity evidence.

Maintain an ordered list of supported formats and explicit transitions, bundled with the app. For each new format retain the source schema and fixtures, define a pure, deterministic migration from its predecessor (even for additive changes), and provide a localised change entry and [automated release checks](acceptance.md#schema-compatibility-and-migration). Each entry identifies source and target, title, new functionality, format changes, data impact and any required review. Keep this catalogue in the application, not in exported user data. Use transition order, not string or decimal sorting.

The browser importer and file validator must use the same migration and validation rules. Reuse applicable transformations for transactional IndexedDB upgrades, without coupling store numbers to file versions. An upgrade failure must leave the prior store intact.

Migration changes representation only. Preserve IDs, codes, wording, obligations, authors, notes, timestamps, revision numbers, lifecycle history, relations, exact package references, frozen baseline contents and deviations. Never publish a draft, create an engineering revision, substitute newer versions, undo redaction or silently discard unknown content. Stop if a lossless mapping is unavailable. Treat missing and empty optional fields as equivalent for conflict checks only where the format explicitly defines that equivalence.

### Implementation baseline: format 1.6

The current file format is **1.6** (`schemas/*.schema.json`; transitions in `src/import-export/migrate.ts`). This is the single place the docs state it. Browser import and CLI validation check the original and every target against precompiled schemas. Archived contracts live in `schemas/1.0/` to `schemas/1.5/`. Open 1.1 to 1.5 read-only projects against their original contract and hash. No storage rewrite or engineering revision is needed for absent optional methods or blocks.

| From → to | Changes |
| --- | --- |
| 1.0 → 1.1 | Package versions: `status: "locked"` becomes `"published"`, `lockedAt` becomes `publishedAt` (same key position). Backup and sharing files get empty `projects` and `projectBaselines`. `schemaVersion` becomes `"1.1"`. |
| 1.1 → 1.2 | Adds optional verification classification. Change only the format version; never infer a method from existing wording. |
| 1.2 → 1.3 | Adds optional tables and references. Change only the format version; no synthetic blocks, roles or revisions. |
| 1.3 → 1.4 | Adds optional static SVG `illustration` blocks (`format`, `content`, `sanitizationVersion`; policy in [svg.md](svg.md)). Change only the format version. |
| 1.4 → 1.5 | Adds optional `organization` on the library and `responsibleUnit` on package versions. Change only the format version; never fill them in. |
| 1.5 → 1.6 | Adds optional `origin` on requirements («Opprinnelse») and `drafts` and `projects` as values in `header.redactedFields`. Change only the format version; never fill in an origin. |

The IndexedDB store is migrated the same way when the app opens it: Dexie version 1 (file format 1.0) is upgraded to version 2, which converts stored package versions with the same function and adds the tables `projects` (index `code`) and `projectBaselines` (indexes `projectId`, `[projectId+versionNumber]`). Test fixtures in 1.0 format are kept in `tests/fixtures/legacy-1.0/`.
