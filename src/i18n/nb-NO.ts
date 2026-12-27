import type { LanguagePack } from './en'
import { coreNbNO } from './sections/core.nb-NO'
import { importNbNO } from './sections/import.nb-NO'
import { uiNbNO } from './sections/ui.nb-NO'

/** Norwegian Bokmål. Must define every key in en.ts (checked by TypeScript). */
export const nbNO: LanguagePack = { ...coreNbNO, ...importNbNO, ...uiNbNO }
