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

**File names.** `<organisation>-<library>-<type>-<YYYY-MM-DD-HHMM>.json` in local time, e.g. `bergen-kommune-sd-krav-sikkerhetskopi-2027-01-01-1301.json` or `…-deling-….json`. Lowercase ASCII (æ→ae, ø→o, å→a), other characters become «-», organisation and library name at most 40 characters each; the organisation is left out when not set. The name is a hint for people only: import reads the type from the file header. The linked library file keeps the name the user chose.

**B. Sharing export:** The user can choose:

- **Author:** include name and title (default), or anonymise so that only title/role is exported.
- **Source references:** include (default) or omit, for security reasons (e.g. internal SharePoint URLs).
- **Projects:** left out (default) or included with «Ta med prosjekter». Since 1.6.
- **Drafts:** never included. Draft requirement and package versions are removed, together with requirements and packages that have no published version and relations to them. Since 1.6.

An export where anything is anonymised or omitted is marked `"redacted": true` with a list of affected fields (`author.name`, `sourceReference`, `drafts`, `projects`). Such a file is a **sharing file, not a complete backup**, and the app warns if it is imported as a restore.

**C. Per-subject export: removed (0.6).** The former «Eksporter per fagområde (ZIP)» wrote one file per subject area and package plus a `manifest.json`. It was removed with the ZIP import: import and export use single JSON files only (a complete backup or a sharing file). Reasons: loose files could miss requirement versions a package needs, ZIP adds unpacking risks (size, paths) and code, and selecting content is done on import instead («Hent krav fra andre» with check boxes). For Git, keep the linked library file in a working copy ([git-sync.md](git-sync.md)); a linked folder with one file per subject area is a possible later feature. The file types `subject`, `package` and `manifest` stay in the schema for old files, but the app and `validate:files` refuse them.

### GitHub Integration: Optional Extension

- Use Octokit.js to fetch repository files and optionally create/update JSON files via the GitHub Contents API.
- First level: read from a public repository, validate and preview before import.
- Next level: optional authorisation, publishing with a commit message, checking the remote file SHA and stopping on conflict.
- No automatic two-way merging in the MVP. No long-lived GitHub tokens in browser storage or embedded in static code.
- Secure write authentication must be investigated separately; a purely static app must not contain GitHub App secrets.
- Local use must work when GitHub is unavailable.

### GitHub Validation

The same JSON Schema files are used in GitHub Actions to check backup and sharing files on commit/PR ([data-repo-ci.md](data-repo-ci.md)).
