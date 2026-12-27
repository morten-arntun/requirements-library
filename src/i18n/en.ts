/**
 * Source language pack. Defines every key. All other packs are type-checked
 * against this one, so a missing key fails the build.
 * Keys are grouped by area: app, nav, action, label, status, obligation, validation.
 */
export const en = {
  'app.title': 'Requirements Library',
  'app.languageLabel': 'Language',
  'language.nb-NO': 'Norsk bokmål',
  'language.en': 'English',
  'obligation.shall': 'Shall',
  'obligation.should': 'Should',
  'status.draft': 'Draft',
  'status.published': 'Published',
  'status.locked': 'Locked',
  'status.active': 'Active',
  'status.withdrawn': 'Withdrawn',
  'validation.schema.required': 'Missing required field "{property}"',
  'validation.schema.type': 'Wrong data type, expected {type}',
  'validation.schema.format': 'Invalid format, expected {format}',
  'validation.schema.pattern': 'Value does not have the expected format',
  'validation.schema.enum': 'Value is not one of the allowed values',
  'validation.schema.const': 'Value is not the expected value',
  'validation.schema.minLength': 'Value must not be empty',
  'validation.schema.minimum': 'Value is too small',
  'validation.schema.minItems': 'List must not be empty',
  'validation.schema.uniqueItems': 'List contains duplicates',
  'validation.schema.unevaluatedProperties': 'Unknown field "{unevaluatedProperty}"',
  'validation.schema.false schema': 'Field is not allowed here',
  'validation.schema.unknown': 'Invalid value',
} as const

export type MessageKey = keyof typeof en
export type LanguagePack = { readonly [K in MessageKey]: string }
