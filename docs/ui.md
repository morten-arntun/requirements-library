# User Interface and Localisation

## User Interface

- Library overview with subject areas, search, filtering and requirement ID.
- Requirement view with current published version, draft, history, revision comments, source reference and obligation level. Source references are shown as plain text; only `http`/`https` URLs are made clickable.
- Actions: "New requirement", "Create revision", "Discard draft", "Delete unpublished requirement", "Publish revision", "Withdraw", "Reactivate", "Compare versions".
- Package view with status (draft/published), exact version references, a warning about newer available requirement versions, the actions "Publish package version", "Create revision", "Discard draft" and "Compare versions", and an "In use by <project> (baseline n)" badge.
- "Import JSON", "Export complete backup", "Export for sharing" (with options for author and source references), "Export by subject".
- Settings in tabs: Subject areas and categories (searchable list of subject areas, one area edited at a time, categories as a collapsible tree with subcategories at any depth), Library (name and prefix), Author.
- Language selector (English / Norsk bokmål).
- Show status for last local save, last successful file export and changes since export. Do not claim data is backed up just because IndexedDB is updated.
- GitHub actions are shown only when the optional integration is enabled.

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
