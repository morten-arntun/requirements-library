/**
 * Offline schema change catalogue (docs/ui.md "Schema upgrade notices").
 * One entry per transition target, in transition order. Shared by the import
 * preview and Settings. Texts are message keys; never stored in exported data.
 */
import type { MessageKey } from '../i18n'
import { SUPPORTED_FORMATS } from '../core/format/migrate'

export interface FormatEntry {
  version: string
  title: MessageKey
  features: MessageKey
  format: MessageKey
  data: MessageKey
  /** Set when the author must acknowledge an effect before import. */
  review?: MessageKey
}

export const FORMAT_CATALOGUE: readonly FormatEntry[] = [
  { version: '1.1', title: 'format.1_1.title', features: 'format.1_1.features', format: 'format.1_1.format', data: 'format.1_1.data' },
  { version: '1.2', title: 'format.1_2.title', features: 'format.1_2.features', format: 'format.1_2.format', data: 'format.1_2.data' },
  { version: '1.3', title: 'format.1_3.title', features: 'format.1_3.features', format: 'format.1_3.format', data: 'format.1_3.data' },
  { version: '1.4', title: 'format.1_4.title', features: 'format.1_4.features', format: 'format.1_4.format', data: 'format.1_4.data' },
  { version: '1.5', title: 'format.1_5.title', features: 'format.1_5.features', format: 'format.1_5.format', data: 'format.1_5.data' },
  { version: '1.6', title: 'format.1_6.title', features: 'format.1_6.features', format: 'format.1_6.format', data: 'format.1_6.data' },
]

/** Targets after `source` through the current format, newest first. Uses transition order, not string sorting. */
export function upgradeEntries(source: string, versions: readonly string[] = SUPPORTED_FORMATS, catalogue: readonly FormatEntry[] = FORMAT_CATALOGUE): FormatEntry[] {
  const start = versions.indexOf(source)
  if (start < 0) return []
  return versions.slice(start + 1).map(v => {
    const entry = catalogue.find(e => e.version === v)
    if (!entry) throw new Error(`Missing catalogue entry for format ${v}`)
    return entry
  }).reverse()
}

/** Full history for Settings, newest first. */
export function formatHistory(catalogue: readonly FormatEntry[] = FORMAT_CATALOGUE): FormatEntry[] {
  return [...catalogue].reverse()
}

export function upgradePath(source: string, versions: readonly string[] = SUPPORTED_FORMATS): string[] {
  const start = versions.indexOf(source)
  return start < 0 ? [] : versions.slice(start)
}
