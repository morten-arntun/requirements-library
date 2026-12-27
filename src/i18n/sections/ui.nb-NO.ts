import type { uiEn } from './ui.en'

export const uiNbNO: { readonly [K in keyof typeof uiEn]: string } = {
  'nav.main': 'Hovednavigasjon',
  'nav.library': 'Bibliotek',
  'nav.requirement': 'Krav',
  'nav.packages': 'Pakker',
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
  'label.unknown': 'Ukjent',
  'label.required': 'Påkrevd',

  'ui.storage.unexportedWarning':
    'Du har endringer som ikke er eksportert. Nettleserlageret er ikke en sikkerhetskopi. Eksporter en fullstendig sikkerhetskopi og lagre filen på et trygt sted.',
  'ui.storage.loading': 'Leser lagringsstatus …',
  'ui.loading': 'Laster …',

  'ui.library.title': 'Bibliotek',
  'ui.library.intro': 'Fagområder og krav i det lokale biblioteket.',
  'ui.library.subjectAreas': 'Fagområder',
  'ui.library.subjectAreasEmpty': 'Ingen fagområder ennå. Legg til fagområder under Innstillinger.',
  'ui.library.requirements': 'Krav',
  'ui.library.requirementsEmptyTitle': 'Ingen krav ennå',
  'ui.library.requirementsEmpty': 'Opprett et nytt krav eller importer en JSON-sikkerhetskopi for å komme i gang.',

  'ui.requirement.title': 'Krav',
  'ui.requirement.emptyTitle': 'Ingen krav valgt',
  'ui.requirement.empty': 'Velg et krav i biblioteket for å se versjoner og historikk.',
  'ui.requirement.selected': 'Detaljer for krav {id} vises her.',

  'ui.packages.title': 'Pakker',
  'ui.packages.intro': 'Kravpakker viser til bestemte publiserte kravversjoner.',
  'ui.packages.emptyTitle': 'Ingen pakker ennå',
  'ui.packages.empty': 'Pakker du oppretter, vises her.',

  'ui.importExport.title': 'Import/eksport',
  'ui.importExport.intro': 'Filene er sikkerhetskopien. Nettleserlageret er bare en arbeidskopi.',
  'ui.importExport.import': 'Import',
  'ui.importExport.importEmpty': 'Import av en fullstendig JSON-sikkerhetskopi blir tilgjengelig her.',
  'ui.importExport.export': 'Eksport',
  'ui.importExport.exportEmpty': 'Fullstendig sikkerhetskopi, eksport for deling og eksport per fagområde blir tilgjengelig her.',

  'ui.settings.title': 'Innstillinger',
  'ui.settings.intro': 'Bibliotekprefiks og fagområder med fagprefiks.',
  'ui.settings.emptyTitle': 'Ingen bibliotekinnstillinger ennå',
  'ui.settings.empty': 'Bibliotekinnstillinger blir tilgjengelige her.',

  'ui.notFound.title': 'Fant ikke siden',
  'ui.notFound.text': 'Adressen samsvarer ikke med noen side i appen.',
}
