import type { LanguagePack } from './en'
import { coreNbNO } from './sections/core.nb-NO'
import { importNbNO } from './sections/import.nb-NO'
import { uiNbNO } from './sections/ui.nb-NO'
import { requirementsNbNO } from './sections/requirements.nb-NO'
import { packagesNbNO } from './sections/packages.nb-NO'
import { ioNbNO } from './sections/io.nb-NO'
import { projectsNbNO } from './sections/projects.nb-NO'
import { documentsNbNO } from './sections/documents.nb-NO'
import { svgNbNO } from './sections/svg.nb-NO'

/** Norwegian Bokmål. Must define every key in en.ts (checked by TypeScript). */
export const nbNO: LanguagePack = { ...coreNbNO, ...importNbNO, ...uiNbNO, ...requirementsNbNO, ...packagesNbNO, ...ioNbNO, ...projectsNbNO, ...documentsNbNO, ...svgNbNO }
