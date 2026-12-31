# Technical Decisions

#Binding principles are in `spec.md`.

## Technology Stack

| Layer | Technology |
| --- | --- |
| User interface | React + TypeScript + Vite |
| UI components | Tailwind CSS (shadcn/ui only when there is a concrete need) |
| Working store | IndexedDB, preferably via Dexie |
| Import/export | JSON with explicit `schemaVersion` |
| Validation | JSON Schema Draft 2020-12 + Ajv with precompiled (standalone) validators + custom domain checks |
| TypeScript types | Generated from JSON Schema, e.g. with `json-schema-to-typescript` |
| Localisation | Typed language packs (`en`, `nb-NO`) with a small in-house lookup function or `i18next`; no runtime string fetching from the network |
| Tests | Vitest + Playwright |
| Hosting | GitHub Pages (static HTTPS), or self-hosted with the Docker image (Caddy, static files, same CSP); see [docker.md](docker.md) |
| Pre-merge testing | [One application repository, feature branches and local PR builds](pr-previews.md). Production on GitHub Pages is never used for previews. Each local build has its own port and storage name. |
| Offline | Optional service worker, after testing against browser and IT policy |
| GitHub | Optional adapter using Octokit.js / GitHub REST API, after the MVP core |

Do not introduce Tauri, Appwrite, Prisma, PostgreSQL, payment systems or authentication in the base app.

## Module Structure

```text
src/
  core/
    models/
    validation/
      schemaValidator.ts       # Replaceable interface
      ajvValidator.ts          # Implementation (Ajv standalone)
      validateReferences.ts
      validateHistory.ts
      validateImport.ts
  modules/
    requirements/
    revisions/
    packages/
  storage/
    repository.ts
    indexeddb/
  import-export/
    importJson.ts
    exportJson.ts
    exportBySubject.ts
  i18n/
    index.ts                 # Lookup function and language selection
    en.ts                    # Source language pack (defines all keys)
    nb-NO.ts                 # Norwegian Bokmål language pack
  integrations/
    github/                  # Optional later module
  ui/
schemas/                     # See data-model.md for conventions
  document.schema.json
  common.schema.json
  library.schema.json
  category.schema.json
  requirement.schema.json
  requirement-version.schema.json
  package.schema.json
  package-version.schema.json
  relation.schema.json
  manifest.schema.json
  config.schema.json
tests/
docs/
```

Modules use a shared storage interface. Implement only the IndexedDB adapter in the MVP. Avoid excessive abstraction and plugin frameworks.

### Implementation Notes (step 1)

- `scripts/generate.ts` produces TypeScript types, precompiled Ajv validators and the config module at build time. Generated files are not committed.
- Ajv runs with `strict: true`; schemas therefore declare `type: "object"` on every subschema that uses `properties` or `required`.
- `config.md` is validated against `config.schema.json`; the build fails if `defaultLanguage` is not in `availableLanguages`.

### Validator Choice

**Chosen validator: Ajv**, configured for Draft 2020-12 with `ajv-formats`. Set `allErrors: true`, `strict: true`, `removeAdditional: false`, `useDefaults: false` and `coerceTypes: false`, so validation does not mutate imported data.

Validators are **precompiled at build time** (Ajv standalone code). The app must not run `new Function`/`eval` in the browser, so it works under a strict Content Security Policy on a work PC.

Expose a small `SchemaValidator` interface so that import and domain logic are not tied to the library's API. Hyperjump JSON Schema or other validators are considered only if Ajv turns out not to meet documented requirements (Draft 2020-12, UUID/date formats, readable errors with field path, CSP, offline). Do not build extra adapters in advance.

Validation error messages shown to the user are produced through the language packs, keyed by error type and field path, not by displaying raw Ajv messages.

### File Format 1.1 (0.13)

- Package versions are published instead of locked, so packages, requirements and project baselines share one versioning model (`draft` → `published`, immutable, mandatory revision comment).
- Migrations are explicit and pure (`src/import-export/migrate.ts`); the same package version migration is used for files and for the Dexie version 1 → 2 upgrade. Only known versions are migrated; anything else is rejected.
- The project file hash is computed with Web Crypto (`crypto.subtle`, SHA-256) over the canonical serialization without `contentHash`, so it is independent of formatting and key order in the file. It detects accidental or manual edits; it is not a signature.
