/**
 * Source language pack, merged from sections/*.en.ts. Defines every key.
 * Other packs are type-checked against it, so a missing key fails the build.
 * Each section file has one owner to avoid merge conflicts.
 */
import { coreEn } from './sections/core.en'
import { importEn } from './sections/import.en'
import { uiEn } from './sections/ui.en'
import { requirementsEn } from './sections/requirements.en'
import { packagesEn } from './sections/packages.en'
import { ioEn } from './sections/io.en'
import { projectsEn } from './sections/projects.en'
import { documentsEn } from './sections/documents.en'
import { svgEn } from './sections/svg.en'

export const en = { ...coreEn, ...importEn, ...uiEn, ...requirementsEn, ...packagesEn, ...ioEn, ...projectsEn, ...documentsEn, ...svgEn } as const

export type MessageKey = keyof typeof en
export type LanguagePack = { readonly [K in MessageKey]: string }
