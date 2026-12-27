import type { LanguagePack } from './en'

/** Norwegian Bokmål. Must define every key in en.ts (checked by TypeScript). */
export const nbNO: LanguagePack = {
  'app.title': 'Kravbibliotek',
  'app.languageLabel': 'Språk',
  'language.nb-NO': 'Norsk bokmål',
  'language.en': 'English',
  'obligation.shall': 'Skal',
  'obligation.should': 'Bør',
  'status.draft': 'Utkast',
  'status.published': 'Publisert',
  'status.locked': 'Låst',
  'status.active': 'Aktiv',
  'status.withdrawn': 'Tilbaketrukket',
  'validation.schema.required': 'Mangler obligatorisk felt «{property}»',
  'validation.schema.type': 'Feil datatype, forventet {type}',
  'validation.schema.format': 'Ugyldig format, forventet {format}',
  'validation.schema.pattern': 'Verdien har ikke forventet format',
  'validation.schema.enum': 'Verdien er ikke en av de tillatte verdiene',
  'validation.schema.const': 'Verdien er ikke den forventede verdien',
  'validation.schema.minLength': 'Verdien kan ikke være tom',
  'validation.schema.minimum': 'Verdien er for liten',
  'validation.schema.minItems': 'Listen kan ikke være tom',
  'validation.schema.uniqueItems': 'Listen inneholder duplikater',
  'validation.schema.unevaluatedProperties': 'Ukjent felt «{unevaluatedProperty}»',
  'validation.schema.false schema': 'Feltet er ikke tillatt her',
  'validation.schema.unknown': 'Ugyldig verdi',
}
