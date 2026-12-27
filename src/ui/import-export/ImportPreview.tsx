import type { ReactNode } from 'react'
import { formatDate } from '../../core/time'
import { COLLECTION_KEYS } from '../../import-export/canonical'
import type { CollectionSummary, ImportPlan } from '../../import-export/importJson'
import { Badge } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { IssueList } from './IssueList'
import { isConflict } from './issues'

const COLUMNS: (keyof CollectionSummary)[] = ['new', 'identical', 'changed', 'conflicting', 'kept']
const FILE_TYPES = ['backup', 'sharing', 'subject', 'package', 'manifest'] as const

export function ImportPreview({ fileName, plan, children }: { fileName: string; plan: ImportPlan; children?: ReactNode }) {
  const { t, formatNumber } = useI18n()
  const conflicts = plan.issues.filter(isConflict)
  const errors = plan.issues.filter((i) => !isConflict(i))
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

      {plan.ok ? (
        <p role="status" className="rounded border border-green-300 bg-green-50 px-3 py-2 text-sm text-green-900">
          {t('io.import.okNotice')}
        </p>
      ) : (
        <div role="alert" className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-950">
          <p className="font-semibold">{t('import.cancelled')}</p>
          <p className="mt-1">{conflicts.length ? t('import.conflictsCancel') : t('io.import.errorsCancel')}</p>
        </div>
      )}

      {h && (
        <dl className="grid min-w-0 grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]" aria-label={t('io.import.headerTitle')}>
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
                  <Badge key={f}>{t(f === 'author.name' ? 'io.redactedField.author' : 'io.redactedField.sourceReference')}</Badge>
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
        <div className="min-w-0 overflow-x-auto rounded border border-neutral-200">
          <table className="w-full text-sm tabular-nums">
            <caption className="sr-only">{t('io.import.summaryTitle')}</caption>
            <thead className="bg-neutral-50 text-xs text-neutral-700">
              <tr>
                <th scope="col" className="px-2 py-1.5 text-left font-medium">
                  {t('io.import.collection')}
                </th>
                {COLUMNS.map((c) => (
                  <th key={c} scope="col" className="px-2 py-1.5 text-right font-medium">
                    {t(`import.summary.${c}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(['library', ...COLLECTION_KEYS] as const).map((k) => (
                <tr key={k} className="border-t border-neutral-200">
                  <th scope="row" className="px-2 py-1.5 text-left font-normal text-neutral-900">
                    {t(`io.collection.${k}`)}
                  </th>
                  {COLUMNS.map((c) => {
                    const n = plan.summary[k][c]
                    const strong = n > 0 && c === 'conflicting'
                    return (
                      <td
                        key={c}
                        className={
                          strong ? 'px-2 py-1.5 text-right font-semibold text-red-700' : n ? 'px-2 py-1.5 text-right text-neutral-900' : 'px-2 py-1.5 text-right text-neutral-500'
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

      <IssueList title={t('io.import.conflicts')} issues={conflicts} tone="conflict" />
      <IssueList title={t('io.import.errors')} issues={errors} tone="error" />
      <IssueList title={t('io.import.warnings')} issues={plan.warnings} tone="warning" />

      {children}
    </section>
  )
}
