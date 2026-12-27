# Export and GitHub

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
