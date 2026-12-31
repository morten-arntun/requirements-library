# Export and GitHub

### Word export

The package document view offers «Last ned Word (.docx)» / “Download Word (.docx)” next to print. The file has the same selection, order, numbering, captions and references as the preview: package code, name, version and status, then sections as headings, each requirement as a heading (`code – title`) with obligation, verification method and version, the prose with resolved references, its tables (heading row repeated on every page, rows not split) and figures, and the source reference. Approved SVG figures are converted to PNG in the browser (2× resolution) with their alternative text; nothing leaves the browser. Blocked figures block the Word export as they block print. Built with the `docx` library, loaded only when used. Code: `src/import-export/docx.ts`.

### Generated captions

For each occurrence, render wording first, then the mixed block list in its stored order, then any included source references. Before rendering prose, assign numbers across the final selection. Expand each [reference](data-model.md#block-references) to the localised type and number of the target in that occurrence. If a package repeats a requirement, each occurrence must point to its own blocks. Preview and print must agree; never silently omit an unresolved target.

Use the [isolated SVG renderer](svg.md#rendering) for illustrations and enforce the [history and export rules](svg.md#json-and-history) for blocked content. A placeholder in the editor is not a substitute for an approved figure in a document.

For every rendered [content block](data-model.md#supplementary-content-blocks), assemble the caption as `{type} {number} – {wording} ({role})`. For both tables and SVG figures, use the versioned `title` in automatic mode or `captionText` in custom mode. Only the wording is customisable. Localise the type and role, never the author's wording. Use the same rule for document preview, browser print/Save as PDF and any future Word or native PDF output. This does not require a native exporter now.

For a table named “Reguleringsparametere”, switching to custom wording can change “Tabell 3 – Reguleringsparametere (normativ)” to “Tabell 3 – Minimumskrav til reguleringsparametere for ventilasjonsaggregater (normativ)” without renaming the table.

For an SVG named “Prinsippskisse”, the automatic caption “Figur 2 – Prinsippskisse (informativ)” can become “Figur 2 – Luftstrøm ved nattkjøling (informativ)” in custom mode without editing the drawing.

| Locale | Table example | Illustration example |
| --- | --- | --- |
| `nb-NO` | Tabell 1 – Reguleringsparametere (normativ) | Figur 1 – Prinsippskisse (informativ) |
| `en` | Table 1 – Reguleringsparametere (normative) | Figure 1 – Prinsippskisse (informative) |

1. Resolve the final selection and pinned versions first. Traverse the rendered document in reading order, including nested sections and each requirement's block order. Use the frozen content when reopening a baseline, not the current library.
2. Start separate table and figure counters at 1 for each output document. Increment once per displayed occurrence, regardless of role. Do not restart at a section, package or page break. Excluded content consumes no number. A standalone requirement preview uses local numbering.
3. Recalculate after reordering or filtering. A selected subset starts at 1 without changing the original document, block IDs or revision history. Repeated table headers across pages do not create new captions.
4. Place the caption above a table or below a figure. Keep it with at least the first table row or the figure on print. Use real text, not text baked into an image. Include a short explanation of both roles in readable packages containing blocks.

### Export Types

**A. Complete backup:** One JSON file with library, categories, all requirements and versions, revision comments, packages and package versions. Used for restoring and moving between PCs. A complete backup is always taken without redaction.

**B. Sharing export:** The user can choose:

- **Author:** include name and title (default), or anonymise so that only title/role is exported.
- **Source references:** include (default) or omit, for security reasons (e.g. internal SharePoint URLs).

An export where anything is anonymised or omitted is marked `"redacted": true` with a list of affected fields. Such a file is a **sharing file, not a complete backup**, and the app warns if it is imported as a restore.

**C. Per-subject GitHub export:** Separate JSON files for primary subject areas, and separate files for packages. Optionally delivered as ZIP. Example:

```text
requirements/
  general.json
  building-automation.json
  access-control.json
  ot-security.json
packages/
  bms-installation.json
```

**Implemented** as «Eksporter per fagområde (ZIP)» in Import/Export (`src/import-export/subjectSet.ts`). Layout: `manifest.json`, `requirements/<prefix>-<area>.json` (fileType `subject`) and `packages/<code>.json` (fileType `package`). A subject file holds its area, the area's subcategories, any other category its requirements use (with that category's parent), the requirements with all versions, and relations whose source is in the file. Projects and baselines are not part of a set. File names are lowercase ASCII (æ→ae, ø→o, å→a). The ZIP uses fixed timestamps, so identical data gives identical files.

Importing a ZIP checks the manifest first: every listed file must exist and match its `sha256` checksum, no unlisted JSON may be present, every file must have the listed file type and the manifest's `libraryId`, and an object repeated in several files (a shared category) must be identical. The files are then combined and planned exactly like a JSON import, including schema, migration, domain and conflict checks.

Per-subject export must preserve UUIDs, revisions and revision comments. It must also include a manifest file with format version and file listing, so that importing a full set can be validated. A single subject file must **not** be treated as a complete backup.

### GitHub Integration: Optional Extension

- Use Octokit.js to fetch repository files and optionally create/update JSON files via the GitHub Contents API.
- First level: read from a public repository, validate and preview before import.
- Next level: optional authorisation, publishing with a commit message, checking the remote file SHA and stopping on conflict.
- No automatic two-way merging in the MVP. No long-lived GitHub tokens in browser storage or embedded in static code.
- Secure write authentication must be investigated separately; a purely static app must not contain GitHub App secrets.
- Local use must work when GitHub is unavailable.

### GitHub Validation

The same JSON Schema files can be used in GitHub Actions to check per-subject JSON files and the manifest on commit/PR. Domain checks must also run on the combined library so that cross-file references are validated. This is a later extension, not a prerequisite for local use.


### Importing single subject and package files

The import also accepts the files of a per-subject set without `manifest.json`: one subject file, one package file, several files chosen together, or a ZIP without manifest (for example files copied out of the data repository). They are combined by `combineLooseFiles` (`src/import-export/subjectSet.ts`) and then planned like any import. Checksums cannot be checked, so the preview warns (`set.looseFiles`). All files must come from the same library. Requirement versions a package refers to must be in the chosen files or already in the local library with the same ID; otherwise the import stops with `set.missingRequirements`, naming the package and the number of missing versions.
