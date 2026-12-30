import type { RequirementVersion } from '../../core/models'
import type { BlockNumbers } from '../../modules/documents'
import type { MessageKey } from '../../i18n/en'
import { cx } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { allShown, useDisplay, type Display } from '../settings/display'
import { Blocks, ReferencedText } from './Blocks'

/** «Vis: [Vis alt] ☑ Kravtekst ☑ Tabeller ☑ Figurer». Changes the setting everywhere. */
export function DisplayToggles({ className }: { className?: string }) {
  const { t } = useI18n()
  const [d, set] = useDisplay()
  const all = allShown(d)
  const box = (key: keyof Display, label: string) => (
    <label className="inline-flex items-center gap-1.5">
      <input type="checkbox" checked={d[key]} onChange={(e) => set({ ...d, [key]: e.target.checked })} />
      {label}
    </label>
  )
  return (
    <div role="group" aria-label={t('display.label')} className={cx('flex flex-wrap items-center gap-x-3 gap-y-1 text-sm', className)} data-testid="display-toggles">
      <span className="font-medium text-neutral-800">{t('display.label')}:</span>
      <button
        type="button"
        className="h-7 rounded border border-neutral-300 bg-white px-2 text-xs font-medium text-neutral-900 hover:bg-neutral-50"
        onClick={() => set({ text: !all, tables: !all, figures: !all })}
      >
        {all ? t('display.hideAll') : t('display.showAll')}
      </button>
      {box('text', t('display.text'))}
      {box('tables', t('display.tables'))}
      {box('figures', t('display.figures'))}
    </div>
  )
}

/**
 * Requirement text, tables and figures as the display setting says. Hidden tables and
 * figures leave a marker ("1 table hidden") that shows them again, so content is never
 * silently missing. Numbering is unchanged by hiding.
 */
export function RequirementContent({ version, numbers, textClassName, alwaysText }: {
  version: RequirementVersion; numbers?: BlockNumbers; textClassName?: string
  /** Keep the text visible regardless of the setting, e.g. when comparing versions. */
  alwaysText?: boolean
}) {
  const { t } = useI18n()
  const [d, set] = useDisplay()
  const blocks = version.contentBlocks ?? []
  const tables = blocks.filter((b) => b.type === 'table').length
  const figures = blocks.length - tables
  const marker = (count: number, key: 'tables' | 'figures', one: MessageKey, many: MessageKey) =>
    count > 0 && !d[key] ? (
      <button
        type="button"
        className="mr-2 mt-1 inline-flex items-center rounded border border-dashed border-neutral-400 px-2 py-0.5 text-xs text-neutral-700 hover:bg-neutral-50"
        onClick={() => set({ ...d, [key]: true })}
      >
        ▸ {t(count === 1 ? one : many, { count })}
      </button>
    ) : null
  return (
    <>
      {(d.text || alwaysText) && <ReferencedText version={version} numbers={numbers} className={textClassName ?? 'text-sm leading-relaxed text-neutral-900'} />}
      <Blocks version={version} numbers={numbers} show={{ tables: d.tables, figures: d.figures }} />
      {(marker(tables, 'tables', 'display.hiddenTable', 'display.hiddenTables') || marker(figures, 'figures', 'display.hiddenFigure', 'display.hiddenFigures')) && (
        <div data-testid="display-hidden">
          {marker(tables, 'tables', 'display.hiddenTable', 'display.hiddenTables')}
          {marker(figures, 'figures', 'display.hiddenFigure', 'display.hiddenFigures')}
        </div>
      )}
    </>
  )
}
