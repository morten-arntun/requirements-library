import type { ReactNode } from 'react'
import { formatDate } from '../../core/time'
import { COLLECTION_KEYS } from '../../import-export/canonical'
import type { CollectionSummary, ImportPlan } from '../../import-export/importJson'
import { Badge } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { upgradeEntries, upgradePath } from '../../import-export/formatCatalogue'
import { FormatNotes } from './FormatNotes'
import { ENVIRONMENT } from '../../core/environment'
import { IssueList } from './IssueList'
import { isConflict } from './issues'

const COLUMNS: (keyof CollectionSummary)[] = ['new', 'identical', 'changed', 'conflicting', 'kept']
const FILE_TYPES = ['backup', 'sharing', 'subject', 'package', 'manifest'] as const

export function ImportPreview({ fileName, plan, children }: { fileName: string; plan: ImportPlan; children?: ReactNode }) {
  const { t, formatNumber } = useI18n()
  const conflicts = plan.issues.filter(isConflict)
  const format = plan.compatibility
  const blocked = format && !plan.ok && format.state !== 'compatible' && format.state !== 'upgrade_available' ? format.state : undefined
  const errors = plan.issues.filter((i) => !isConflict(i) && !(blocked && i.code === 'import.unsupportedSchemaVersion'))
  const upgrade = plan.ok && format?.state === 'upgrade_available'
  const warnings = plan.warnings.filter(i => !upgrade || i.code !== 'import.migrated')
  const h = plan.header
  const fileType = h && (FILE_TYPES as readonly string[]).includes(h.fileType) ? t(`io.fileType.${h.fileType}`) : h?.fileType

  return (
    <section aria-labelledby="io-preview-title" className="flex min-w-0 flex-col gap-3" data-testid="io-import-preview">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <h3 id="io-preview-title" className="text-sm font-semibold text-neutral-900">
          {t('io.import.previewTitle')}
        </h3>
        <span className="min-w-0 font-mono text-xs break-all text-neutral-700">{fileName}</span>
      </div>

      {blocked && format ? (
        <div role="alert" data-testid="schema-status" data-state={format.state}
          className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm break-words text-red-950">
          <p className="font-semibold">{t(`import.format.${blocked}`)}</p>
          {format.source && <p className="mt-1">{t('import.format.versions', { ...format })}</p>}
          <p className="mt-1">{t(`import.format.${blocked}.help`, { ...format })}</p>
          <p className="mt-1">{t('import.cancelled')}</p>
        </div>
      ) : upgrade ? (
        <div role="status" data-testid="schema-status" data-state={format.state}
          className="rounded border border-blue-300 bg-blue-50 px-3 py-2 text-sm text-blue-950">
          <p className="font-semibold">{t('import.format.upgrade_available')}</p>
          <p className="mt-1">{t('import.format.upgradeHelp', { ...format })}</p>
          {(() => {
            const path = upgradePath(format.source)
            const count = path.length - 1
            return <p className="mt-1" data-testid="upgrade-path">{t(count === 1 ? 'format.pathOne' : 'format.path', { path: path.join(' → '), count })}</p>
          })()}
          <p className="mt-1">{t('format.newBackups', { ...format })}</p>
          <FormatNotes entries={upgradeEntries(format.source)} />
          <p className="mt-1">{t('io.import.okNotice')}</p>
        </div>
      ) : plan.ok ? (
        <p role="status" className="rounded border border-green-300 bg-green-50 px-3 py-2 text-sm text-green-900">
          {format && <strong className="block" data-testid="schema-status" data-state={format.state}>
            {t('import.format.compatible', { ...format })}
          </strong>}
          {t('io.import.okNotice')}
        </p>
      ) : (
        <div role="alert" className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-950">
          <p className="font-semibold">{t('import.cancelled')}</p>
          <p className="mt-1">{conflicts.length ? t('import.conflictsCancel') : t('io.import.errorsCancel')}</p>
        </div>
      )}

      {ENVIRONMENT.kind === 'production' && plan.result?.library?.prefix === 'DEMO' && (
        <p role="alert" data-testid="demo-import-warning" className="rounded border border-amber-400 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-950">
          {t('demo.importWarning')}
        </p>
      )}

      {h && (
        <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm" aria-label={t('io.import.headerTitle')}>
          <dt className="text-neutral-700">{t('io.header.fileType')}</dt>
          <dd className="font-medium text-neutral-900">{fileType}</dd>
          <dt className="text-neutral-700">{t('io.header.title')}</dt>
          <dd className="min-w-0 font-medium break-words text-neutral-900">{h.title}</dd>
          <dt className="text-neutral-700">{t('io.header.createdAt')}</dt>
          <dd className="font-medium text-neutral-900 tabular-nums">
            {formatDate(h.createdAt)} {h.createdAt.slice(11, 16)} UTC
          </dd>
          <dt className="text-neutral-700">{t('io.header.generator')}</dt>
          <dd className="min-w-0 font-medium break-words text-neutral-900">
            {h.generator.name} {h.generator.version}
          </dd>
          <dt className="text-neutral-700">{t('io.header.redacted')}</dt>
          <dd className="flex flex-wrap items-center gap-1 font-medium text-neutral-900">
            {h.redacted ? (
              <>
                <Badge tone="warning">{t('label.yes')}</Badge>
                {(h.redactedFields ?? []).map((f) => (
                  <Badge key={f}>{t(({ 'author.name': 'io.redactedField.author', sourceReference: 'io.redactedField.sourceReference', drafts: 'io.redactedField.drafts', projects: 'io.redactedField.projects' } as const)[f])}</Badge>
                ))}
              </>
            ) : (
              t('label.no')
            )}
          </dd>
          {h.comment && (
            <>
              <dt className="text-neutral-700">{t('io.header.comment')}</dt>
              <dd className="min-w-0 whitespace-pre-wrap break-words text-neutral-900">{h.comment}</dd>
            </>
          )}
        </dl>
      )}

      {h && (
        <div className="hidden min-w-0 overflow-x-auto rounded border border-neutral-200 sm:block">
          <table className="w-full text-sm tabular-nums">
            <caption className="sr-only">{t('io.import.summaryTitle')}</caption>
            <thead className="bg-neutral-50 text-xs text-neutral-700">
              <tr>
                <th scope="col" className="px-1.5 py-1.5 text-left font-medium sm:px-2">
                  {t('io.import.collection')}
                </th>
                {COLUMNS.map((c) => (
                  <th key={c} scope="col" className="px-1.5 py-1.5 text-right align-bottom font-medium sm:px-2">
                    {t(`import.summary.${c}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(['library', ...COLLECTION_KEYS] as const).map((k) => (
                <tr key={k} className="border-t border-neutral-200">
                  <th scope="row" className="px-1.5 py-1.5 text-left font-normal text-neutral-900 sm:px-2">
                    {t(`io.collection.${k}`)}
                  </th>
                  {COLUMNS.map((c) => {
                    const n = plan.summary[k][c]
                    const strong = n > 0 && c === 'conflicting'
                    return (
                      <td
                        key={c}
                        className={
                          strong ? 'px-1.5 py-1.5 text-right font-semibold text-red-700 sm:px-2' : n ? 'px-1.5 py-1.5 text-right text-neutral-900 sm:px-2' : 'px-1.5 py-1.5 text-right text-neutral-500 sm:px-2'
                        }
                      >
                        {formatNumber(n)}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {h && (
        <ul className="flex flex-col divide-y divide-neutral-200 rounded border border-neutral-200 text-sm sm:hidden" aria-label={t('io.import.summaryTitle')}>
          {(['library', ...COLLECTION_KEYS] as const).map((k) => {
            const parts = COLUMNS.filter((c) => plan.summary[k][c] > 0)
            return (
              <li key={k} className="flex flex-wrap justify-between gap-x-3 px-2 py-1.5">
                <span className="text-neutral-900">{t(`io.collection.${k}`)}</span>
                <span className="text-right tabular-nums">
                  {parts.length === 0 && <span className="text-neutral-600">0</span>}
                  {parts.map((c, i) => (
                    <span key={c} className={c === 'conflicting' ? 'font-semibold text-red-700' : 'text-neutral-800'}>
                      {i > 0 && ', '}
                      {formatNumber(plan.summary[k][c])} {t(`import.summary.${c}`).toLowerCase()}
                    </span>
                  ))}
                </span>
              </li>
            )
          })}
        </ul>
      )}

      <IssueList title={t('io.import.conflicts')} issues={conflicts} tone="conflict" />
      <IssueList title={t('io.import.errors')} issues={errors} tone="error" />
      <IssueList title={t('io.import.warnings')} issues={warnings} tone="warning" />

      {children}
    </section>
  )
}
