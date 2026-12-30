import type { LibraryData, ProjectBaseline } from '../../core/models'
import { formatDate } from '../../core/time'
import { useI18n } from '../i18n/I18nContext'
import { authorText } from '../packages/helpers'
import { ChangeTypeBadge, DecisionBadge } from './shared'

type ReadData = Pick<LibraryData, 'requirements' | 'requirementVersions'>

/** Read-only list of the review items of a baseline with their decisions. Scrolls when long. */
export function DecisionsTable({ data, baseline }: { data: ReadData; baseline: ProjectBaseline }) {
  const { t } = useI18n()
  const reqs = new Map(data.requirements.map((r) => [r.id, r]))
  const versions = new Map(data.requirementVersions.map((v) => [v.id, v]))
  // Same order in the app and in an exported file (export may reorder items): by requirement code.
  const items = [...baseline.items].sort((a, b) => (reqs.get(a.requirementId)?.code ?? '').localeCompare(reqs.get(b.requirementId)?.code ?? '') || a.type.localeCompare(b.type))
  if (!items.length) return <p className="text-sm text-neutral-700">{t('project.decisions.none')}</p>
  return (
    <div className="max-h-[32rem] overflow-auto rounded border border-neutral-200 bg-white">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{t('project.decisions.title')}</caption>
        <thead className="sticky top-0 border-b border-neutral-200 bg-neutral-50 text-xs text-neutral-700">
          <tr>
            <th scope="col" className="px-3 py-2 font-semibold">
              {t('project.entries.requirement')}
            </th>
            <th scope="col" className="px-3 py-2 font-semibold">
              {t('project.decisions.decision')}
            </th>
            <th scope="col" className="px-3 py-2 font-semibold max-md:hidden">
              {t('project.decisions.by')}
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((it) => {
            const from = it.fromVersionId ? versions.get(it.fromVersionId) : undefined
            const to = it.toVersionId ? versions.get(it.toVersionId) : undefined
            return (
              <tr key={it.id} className="border-b border-neutral-100 align-top last:border-0">
                <td className="min-w-36 px-3 py-1.5">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-medium text-neutral-800">{reqs.get(it.requirementId)?.code}</span>
                    <ChangeTypeBadge type={it.type} />
                  </span>
                  <span className="block break-words text-neutral-900">{(to ?? from)?.title}</span>
                  {(from || to) && (
                    <span className="block text-xs text-neutral-700">
                      {from && to
                        ? t('project.item.fromTo', { from: from.versionNumber, to: to.versionNumber })
                        : t('project.entries.versionValue', { n: (to ?? from)!.versionNumber })}
                    </span>
                  )}
                </td>
                <td className="min-w-40 px-3 py-1.5">
                  <DecisionBadge item={it} />
                  {it.comment && <span className="mt-0.5 block text-xs break-words whitespace-pre-line text-neutral-800">{it.comment}</span>}
                  {it.deviationText && (
                    <span className="mt-0.5 block border-l-2 border-amber-400 pl-2 text-xs break-words whitespace-pre-line text-neutral-800">{it.deviationText}</span>
                  )}
                </td>
                <td className="px-3 py-1.5 text-xs text-neutral-700 max-md:hidden">
                  {it.author && <span className="block break-words">{authorText(it.author)}</span>}
                  {it.decidedAt && <span className="block whitespace-nowrap">{formatDate(it.decidedAt)}</span>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
