import type { uiEn } from './ui.en'

export const uiNbNO: { readonly [K in keyof typeof uiEn]: string } = {
  'nav.main': 'Hovednavigasjon',
  'nav.library': 'Bibliotek',
  'nav.requirement': 'Krav',
  'nav.packages': 'Kravpakker',
  'nav.importExport': 'Import/eksport',
  'nav.settings': 'Innstillinger',

  'action.skipToContent': 'Gå til hovedinnhold',
  'action.close': 'Lukk',
  'action.cancel': 'Avbryt',
  'action.confirm': 'Bekreft',
  'action.exportBackup': 'Eksporter sikkerhetskopi',
  'action.backToLibrary': 'Tilbake til biblioteket',

  'label.language': 'Språk',
  'label.storageStatus': 'Lagringsstatus',
  'label.lastSaved': 'Sist lagret',
  'label.lastExported': 'Sist eksportert',
  'label.changesSinceExport': 'Endringer siden eksport',
  'label.never': 'Aldri',
  'label.yes': 'Ja',
  'label.no': 'Nei',

  'ui.storage.unexportedWarning':
    'Du har endringer som ikke er eksportert. Nettleserlageret er ikke en sikkerhetskopi. Eksporter en komplett sikkerhetskopi og lagre filen på et trygt sted.',
  'ui.storage.loading': 'Leser lagringsstatus …',
  'ui.loading': 'Laster …',

  'ui.library.title': 'Bibliotek',
  'ui.library.subjectAreas': 'Fagområder',
  'ui.library.subjectAreasEmpty': 'Ingen fagområder ennå. Legg til fagområder under Innstillinger.',
  'ui.library.requirements': 'Krav',
  'ui.library.requirementsEmptyTitle': 'Ingen krav ennå',
  'ui.library.requirementsEmpty': 'Opprett et nytt krav eller importer en JSON-sikkerhetskopi for å komme i gang.',

  'ui.requirement.title': 'Krav',
  'ui.requirement.emptyTitle': 'Ingen krav valgt',
  'ui.requirement.empty': 'Velg et krav i biblioteket for å se versjoner og historikk.',


  'ui.importExport.title': 'Import/eksport',
  'ui.importExport.intro': 'Filene er sikkerhetskopien. Nettleserlageret er bare en arbeidskopi.',
  'ui.importExport.import': 'Import',
  'ui.importExport.export': 'Eksport',

  'ui.settings.title': 'Innstillinger',
  'ui.settings.intro': 'Bibliotekprefiks og fagområder med fagprefiks.',
  'ui.settings.emptyTitle': 'Ingen bibliotekinnstillinger ennå',

  'ui.notFound.title': 'Fant ikke siden',
  'ui.notFound.text': 'Adressen samsvarer ikke med noen side i appen.',
  'ui.breadcrumb': 'Brødsmulesti',
}
