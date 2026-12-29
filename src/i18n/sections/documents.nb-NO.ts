import type { documentsEn } from './documents.en'

export const documentsNbNO: { readonly [K in keyof typeof documentsEn]: string } = {
  'doc.open': 'Vis dokument',
  'doc.back': 'Tilbake til kravpakken',
  'doc.print': 'Skriv ut eller lagre som PDF',
  'doc.selection': 'Velg krav',
  'doc.selectionHelp': 'Tabellene nummereres fra 1 for de valgte kravene. Selve kravpakken endres ikke.',
  'doc.selectAll': 'Velg alle',
  'doc.selectNone': 'Velg ingen',
  'doc.selected': '{n} av {total} krav valgt',
  'doc.draftNotice': 'Utkast, ikke endelig',
  'doc.empty': 'Ingen krav valgt.',
  'doc.missingRequirement': 'Fant ikke kravversjonen',
  'doc.unresolved': 'ugyldig tabellreferanse',
  'doc.figure': 'Figur',
  'doc.references': 'Referanser i kravteksten',
  'doc.insertReference': 'Sett inn referanse i teksten',
  'doc.textPreview': 'Kravteksten blir seende slik ut:',
}
