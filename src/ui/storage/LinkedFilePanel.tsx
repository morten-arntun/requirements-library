import { ENVIRONMENT } from '../../core/environment'
import { formatDate } from '../../core/time'
import type { MessageKey } from '../../i18n'
import { Button, Panel } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { useLibrary } from './LibraryContext'
import { useLinkedFile, useLinkedFileOptional, type LinkedFileValue } from './LinkedFileContext'

function Issues({ lf }: { lf: LinkedFileValue }) {
  const { t } = useI18n()
  if (!lf.issues.length) return null
  return (
    <ul className="mt-1 list-disc pl-5 text-xs">
      {lf.issues.slice(0, 5).map((i, n) => (
        <li key={n}>{t(i.code as MessageKey, i.params)}</li>
      ))}
      {lf.issues.length > 5 && <li>{t('linked.moreIssues', { count: lf.issues.length - 5 })}</li>}
    </ul>
  )
}

/** Status line plus the actions that fit the status. Used in Settings and in the banner. */
function Actions({ lf, compact }: { lf: LinkedFileValue; compact?: boolean }) {
  const { t } = useI18n()
  const size = compact ? 'sm' : 'md'
  return (
    <div className="flex flex-wrap gap-2">
      {lf.status === 'permission' && (
        <Button size={size} variant="primary" onClick={lf.grant} disabled={lf.busy}>
          {t('linked.grant')}
        </Button>
      )}
      {lf.status === 'outside' && (
        <Button size={size} variant="primary" onClick={lf.mergeFromFile} disabled={lf.busy}>
          {t('linked.merge')}
        </Button>
      )}
      {(lf.status === 'outside' || lf.status === 'conflict' || lf.status === 'error') && (
        <Button size={size} onClick={() => window.confirm(t('linked.overwriteConfirm')) && lf.overwriteFile()} disabled={lf.busy}>
          {t('linked.overwrite')}
        </Button>
      )}
    </div>
  )
}

export function LinkedFilePanel() {
  const { t } = useI18n()
  const { data } = useLibrary()
  const lf = useLinkedFile()
  if (ENVIRONMENT.kind === 'demo') return null
  return (
    <Panel title={t('linked.title')}>
      <div className="flex flex-col gap-3 text-sm" data-testid="linked-file">
        <p className="text-neutral-800">{t('linked.intro')}</p>
        {lf.status === 'unsupported' ? (
          <p className="rounded border border-amber-400 bg-amber-50 px-3 py-2 text-amber-950">{t('linked.unsupported')}</p>
        ) : lf.status === 'off' ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={lf.connectNew} disabled={lf.busy || !data}>
              {t('linked.new')}
            </Button>
            <Button onClick={lf.connectExisting} disabled={lf.busy}>
              {t('linked.existing')}
            </Button>
          </div>
        ) : (
          <>
            <p data-testid="linked-status">
              <span className="font-medium">{lf.fileName}</span> · {t(`linked.status.${lf.status}` as MessageKey)}
              {lf.savedAt && lf.status === 'synced' && <> · {t('linked.savedAt', { at: formatDate(lf.savedAt) })}</>}
            </p>
            {lf.message && <p className="text-red-700">{lf.message}</p>}
            <Issues lf={lf} />
            <Actions lf={lf} />
            <div>
              <Button size="sm" onClick={lf.disconnect} disabled={lf.busy}>
                {t('linked.disconnect')}
              </Button>
            </div>
          </>
        )}
        <p className="text-xs text-neutral-700">{t('linked.hint')}</p>
      </div>
    </Panel>
  )
}

/** Shown above the page when the linked file needs attention. */
export function LinkedFileBanner() {
  const { t } = useI18n()
  const lf = useLinkedFileOptional()
  if (!lf || !['permission', 'outside', 'conflict', 'error'].includes(lf.status)) return null
  const warn = lf.status === 'conflict' || lf.status === 'error'
  return (
    <div
      role={warn ? 'alert' : 'status'}
      data-testid="linked-banner"
      className={(warn ? 'border-red-300 bg-red-50 text-red-950' : 'border-amber-300 bg-amber-50 text-amber-950') + ' border-b px-4 py-2 text-sm print:hidden'}
    >
      <div className="mx-auto flex max-w-[120rem] flex-wrap items-center gap-x-4 gap-y-2">
        <p>
          <span className="font-medium">{lf.fileName}</span>: {t(`linked.banner.${lf.status}` as MessageKey)}
        </p>
        <Actions lf={lf} compact />
      </div>
    </div>
  )
}
