# User Interface and Localisation

## Preview banner

In [PR preview builds](pr-previews.md), show a persistent text banner above the app navigation on every screen, including first run. Include the PR number and short commit ID, not just a colour. Never show it in production.

- `nb-NO`: «Forhåndsvisning av PR #{number} ({commit}). Bruk kun testdata.»
- `en`: “Preview of PR #{number} ({commit}). Use test data only.”

## User Interface

- Library overview with subject areas, search, filtering and requirement ID.
- Requirement view with current published version, draft, history, revision comments, source reference and obligation level. Source references are shown as plain text; only `http`/`https` URLs are made clickable.
- Actions: "New requirement", "Create revision", "Discard draft", "Delete unpublished requirement", "Publish revision", "Withdraw", "Reactivate", "Compare versions".
- Package view with status (draft/published), exact version references, a warning about newer available requirement versions, the actions "Publish package version", "Create revision", "Discard draft" and "Compare versions", and a «Brukes i prosjekter (n)» button that lists the projects and baselines using the version in a dialog.
- "Import JSON", "Export complete backup", "Export for sharing" (with options for author and source references), "Export by subject".
- Settings in tabs: Subject areas and categories (searchable list of subject areas, one area edited at a time, categories as a collapsible tree with subcategories at any depth), Library (name and prefix), Author.
- Language selector (English / Norsk bokmål).
- Show status for last local save, last successful file export and changes since export. Do not claim data is backed up just because IndexedDB is updated.
- GitHub actions are shown only when the optional integration is enabled.

### Verification method

New and editable drafts offer a single optional method. Use inspection for observable attributes, analysis for calculations, demonstration for showing an operation, test for measured results against criteria and document review for submitted evidence. Unspecified is not an approval. Copy the method into a new draft and allow clearing it. Show changes in revision comparison and use the pinned revision in packages and projects.

### Table and illustration classification

Show the requirement text first, then a single ordered list of tables and illustrations with “Move up” / “Flytt opp” and “Move down” / “Flytt ned” controls. Do not interleave blocks with paragraphs. Keep source references after the list. Explain that a table or figure cannot replace the required wording.

“Insert reference” / “Sett inn referanse” lists only this version's blocks by type and name. Insert a readable reference at the cursor, not a literal number. Keep it anchored when surrounding text changes, update its label after moves and allow explicit removal or retargeting. Prevent deleting a referenced block until its references are removed or reassigned.

Give each block a name field and two radio buttons with no default on new blocks: “Normative” / “Normativ” (defines the parent requirement at its existing obligation level) and “Informative” / “Informativ” (explanation only). Copy existing choices into new revisions. Allow incomplete drafts, identify missing fields beside the affected block and block publication until completed.

Show a read-only [caption preview](export.md#generated-captions) as the author edits the name, role or order. Indicate missing fields explicitly rather than guessing a role. Distinguish local preview numbering from final document numbering. Show the classification in text, not just colour, in requirement, package, comparison and baseline views.

#### Table and SVG figure captions

Use the same controls for tables and SVG illustrations. For figures, replace the two table-specific labels below with “Figurtekst” / “Figure caption” and “Egendefinert figurtekst” / “Custom figure caption”. Preview the caption below the illustration, outside the SVG.

| Field (nb-NO / en) | Behaviour |
| --- | --- |
| Navn / Name | The table or figure name. Required for publication in both modes. |
| Klassifisering / Classification | Normativ or Informativ, independent of caption mode. |
| Tabelltekst / Table caption | Radio group: Automatisk / Automatic (default) or Egendefinert / Custom. |
| Egendefinert tabelltekst / Custom caption text | Show only in Custom mode. On first selection, prefill from the name. Edit the wording only, without the type label, number or classification. |
| Forhåndsvisning / Preview | Read-only complete caption. Update immediately on mode, text, name, position or role changes. |

Automatic follows name edits. Custom wording stays independent of the name. Switching back to Automatic restores the name in the preview; retain unsaved custom wording locally for toggling back during the same edit. Do not save hidden wording in Automatic mode. If Custom is blank, show an inline message and allow saving the draft, but prevent publication rather than silently substituting the name.

#### Table builder

Keep headings separate from data. Select a row and column by focusing a data cell or using the numbered selectors. Focusing a heading selects its column only. Move the selection one position at a time, taking the heading along with its column. Add blank rows at the bottom and blank columns at the right. Keep at least one data row and one column. Confirm removal of rows, columns and headings; cancellation must leave all values unchanged.

Use multi-line plain-text fields without trimming or locale conversion. Preview the unsaved grid with the same caption and table renderer as published versions. In revision comparison, match tables by stable block ID, then compare headings and cells by position. Mark old and new values, including transitions to and from empty cells. Moving a row or column may mark several positions as changed.

#### SVG illustration input

Offer “Lim inn SVG” / “Paste SVG” and “Velg SVG-fil” / “Choose SVG file” in drafts. Follow the [review rules](svg.md#input-and-review). Show localised results: “Godkjent” / “Clean”, “Endret” / “Modified” or “Avvist” / “Rejected”. For changes, list removal counts by category and ask the author to verify labels, arrows and symbols before accepting. Never show raw markup as a preview. Allow cancellation without replacing the current figure.

#### Paste from Excel

Use HTML or tabs only to identify table structure. Preview and insert all values as text, with no locale detection, conversion options or automatic reformatting. Commas and decimal points are never column delimiters.

1. In a new or existing draft table, offer “Lim inn fra Excel” / “Paste from Excel” with a focused paste target. Also accept Ctrl+V or Cmd+V directly on a selected grid cell. Leave ordinary text-field paste unchanged. Read only the user-initiated paste event, locally, without uploading a workbook or requesting background clipboard access.
2. Parse one rectangular range. Prefer a single usable HTML table using inert, non-networked text extraction; otherwise accept tab-separated plain text with quoted fields, escaped quotes, embedded line breaks and CRLF or LF row endings. Ignore a final record terminator, not trailing empty cells. Reject ambiguous multiple ranges or inconsistent row widths with a localised explanation and no changes.
3. Preview the values, dimensions and destination before applying. For a new table, offer “Første rad er kolonneoverskrifter” / “First row contains column headings”. If selected, use the first row as headings only; otherwise retain it as data. For detected merged cells, warn and require confirmation of the flattened preview: place text in the top-left cell and leave covered cells empty.
4. For an existing table, start at the selected data cell, keep headings and metadata unchanged and preview any extra rows or columns needed. Identify populated cells that would be replaced, including those cleared by incoming blanks. Require explicit overwrite confirmation when applicable.
5. Apply the complete range and any expansion as one undoable edit. Cancellation or failure leaves the draft unchanged. Never paste into a published version or frozen snapshot.

### Schema upgrade notices

The import preview distinguishes five states. A registered current format is `compatible`; only a registered earlier format has `upgrade_available`. A numeric major.minor version above the current format is `newer_unsupported`; an unregistered older version is `legacy_unsupported`. Missing, non-string or malformed versions are `invalid_version`. The last three block import without an override. Compatibility never bypasses file or domain validation.

- In the import preview, show the original and target file formats, upgrade path and number of transitions. Explain that the original file stays unchanged and new backups use the target format. Show no upgrade notice for the current format.
- Nest a collapsible section for each transition under “What's new?”. Include every target after the source through the current format, exactly once, newest first. Expand the newest by default, collapse earlier entries and provide expand/collapse all. Each entry separates new features, format changes and effects on existing data.
- For example, a 1.1 file opened by a hypothetical 1.3 importer shows the path 1.1 → 1.2 → 1.3, with 1.3 expanded and 1.2 collapsed. It does not show the 1.1 release notes. Migration itself runs in the opposite order to the displayed entries.
- Use an informational notice for routine upgrades. Require explicit acknowledgement of any review warning before enabling “Import and upgrade”. Block unsafe or unsupported imports with an actionable error; acknowledgement cannot override a failure. Keep cancellation available before commit.
- After success, show the resulting format and offer “Export complete backup”. In Settings, show the application version, current and supported file formats and full schema change history from the same offline catalogue. Localise all entries, controls and messages in every supported language, including English and Norwegian Bokmål.

### Search and duplicates

The library search matches every word in any order, case-insensitively, in code, title, text, source reference, table names, headings and cells, and figure names and alternative text of the two latest versions. Filters: subject area, category, status, obligation and verification method (including “unspecified”).

«Mulige duplikater» / “Possible duplicates” in the library lists pairs of non-withdrawn requirements with similar wording (title, text and table cells of the version shown in the list), most similar first, up to 200. Similarity ignores case, punctuation and common Norwegian and English function words, and averages word-set and word-pair overlap; pairs at 60 % or more are shown. Each requirement page has «Lignende krav» / “Similar requirements” with up to five matches at 45 % or more. Nothing is merged or changed automatically. Code: `src/modules/requirements/similarity.ts`.
### Review drafts

«Gjennomgang» / “Review” (`#/review`) lists every active draft of a requirement that is not withdrawn, ordered by subject area, then creation (import) order. Filters: subject area, “Never published” or “New revisions”, and a case-insensitive search in source reference, title and text. One draft is shown at a time with the same read-only view as a published version.

- **Publish** (P) opens the normal publication dialog; a comment is still required. The first item suggests the standard first-publication comment; after that, the last comment used is suggested again.
- **Edit** (E) opens the requirement. **Skip** (N or →) moves the draft to the end of the queue for this session. **Previous** (B or ←). **Delete draft** only for requirements that were never published, after confirmation.
- Shortcuts are ignored while typing in a field or when a dialog is open. Nothing about the queue is stored; it is derived from the library each time.

### Localisation

- **English (`en`) is the source language pack** and defines every key. **Norwegian Bokmål (`nb-NO`)** is the first additional pack.
- All user-facing text (labels, buttons, dialogs, warnings, validation errors, empty states) comes from the language packs. No hard-coded UI strings in components.
- Language packs are TypeScript objects bundled with the app; the `nb-NO` pack is type-checked against the `en` keys so that a missing key fails the build.
- If a key is missing at runtime, fall back to English.
- The default language comes from `defaultLanguage` in `config.md` (default `nb-NO`), and the selector offers the languages in `availableLanguages` (default `nb-NO` and `en`). English remains the source pack and runtime fallback. The user's choice is stored locally in the browser and is not part of library data or exports.
- Display labels for stored values are translated, e.g. `shall`/`should` → "Shall"/"Should" in English and "Skal"/"Bør" in Norwegian; `withdrawn` → "Withdrawn"/"Tilbaketrukket".
- Requirement content, revision comments, category names and prefixes are user data and are never translated.
- Numbers use the language's conventions; dates always use `YYYY-MM-DD`.
- Adding a new language must require only a new pack file and a selector entry, without code changes elsewhere.

## Show text, tables and figures

Lists that show whole requirements (library list, package editor, «Gjennomgang», project entries and change review) have «Vis» / “Show” with «Vis alt»/«Skjul alt» and three checkboxes: «Kravtekst», «Tabeller», «Figurer». One setting for the whole app, stored in the browser (`reqlib.display`), never in the JSON. Hidden tables or figures leave a marker such as «1 tabell skjult» that shows them again; numbering does not change. The requirement page, comparisons of wording and printed or exported documents always show everything. Shared code: `src/ui/requirements/Display.tsx`, `src/ui/settings/display.ts`.

### Demo mode

The start page with no library («Opprett kravbibliotek») has a box «Prøv med demodata» with «Last inn demobibliotek» / “Load demo library”, so people can try the program without their own data. In production builds the button starts «Demomodus»; in PR previews and the dev server it loads the demo library straight into the build's own namespace. Settings has no demo tools.

- The box is shown only while no library is set up in this browser, so demo data and a real library are never confused.
- Demo mode is a flag (`reqlib.demoMode`) that switches the build to its own storage namespace, `reqlib-demo` (IndexedDB and local storage), so demo data and a real library are never mixed. The language is copied over; the author defaults to the demo author.
- The first time, the demo library is built with the app's own operations (`src/demo/demoLibrary.ts`): 28 requirements in three subject areas, most made up and a few short quotations from Statsbygg PA 5601/PA 5602 and Bergen kommune «Automatisering og SD-anlegg» with the source in «Kilde»; five requirement packages (one with a newer version); three fictional projects: DEMO-P-001 with a requirement in two packages, DEMO-P-002 with open library changes, DEMO-P-003 with baseline 2 and a deviation.
- A banner «Demomodus» is shown on every screen with «Avslutt demomodus». The unexported-changes warning is not shown in demo mode.
- «Avslutt demomodus» (asks first) deletes the demo data in this browser and returns to the start page without a library. «Slett biblioteket» is hidden in demo mode.
- In PR previews and the dev server the demo library is an ordinary library in that build's namespace; remove it with Settings › Bibliotek › «Slett biblioteket» (type `DEMO`).

