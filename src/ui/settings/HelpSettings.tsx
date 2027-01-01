import type { MessageKey } from '../../i18n'
import { Panel } from '../components'
import { useI18n } from '../i18n/I18nContext'

/** Questions in «Hjelp». Keys: help.<id>.q and help.<id>.a. */
const FAQ = ['where', 'backup', 'fileTypes', 'move', 'linked', 'git', 'drafts', 'packages', 'projects', 'share', 'demo', 'login'] as const

/** Settings › «Hjelp»: short FAQ for testers and new users. */
export function HelpSettings() {
  const { t } = useI18n()
  return (
    <Panel title={t('help.title')}>
      <p className="mb-3 text-sm text-neutral-700">{t('help.intro')}</p>
      <div className="flex flex-col divide-y divide-neutral-200 dark:divide-neutral-700">
        {FAQ.map((id) => (
          <details key={id} className="py-2" data-testid={`help-${id}`}>
            <summary className="cursor-pointer text-sm font-semibold">{t(`help.${id}.q` as MessageKey)}</summary>
            <p className="mt-1.5 text-sm">{t(`help.${id}.a` as MessageKey)}</p>
          </details>
        ))}
      </div>
    </Panel>
  )
}
