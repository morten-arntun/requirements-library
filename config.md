# App Configuration

The JSON block below is read at build time and validated against `schemas/config.schema.json`. Change a value, then rebuild and redeploy the app.

| Key | Meaning |
| --- | --- |
| `maxImportFileSizeMB` | Largest file accepted by import |
| `maxImportObjects` | Largest total number of objects in one import |
| `maxRequirementTextLength` | Longest allowed requirement text (characters) |
| `warnRequirementTextLength` | Requirement texts longer than this give a warning |
| `defaultLanguage` | UI language on first start: `nb-NO` or `en` |
| `availableLanguages` | Languages offered in the language selector |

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
