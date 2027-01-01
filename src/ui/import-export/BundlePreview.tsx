import type { LibraryData, PackageNode } from '../../core/models'
import { NEW_SUBJECT, type BundleContents } from '../../import-export/bundle'
import { ObligationBadge } from '../components'
import { useI18n } from '../i18n/I18nContext'

const MAX_PER_SUBJECT = 50

/** Whether a source subject area is reused or created, shown next to the mapping. */
export function SubjectMapStatus({ target, prefix, name, local }: { target: string | undefined; prefix?: string; name: string; local: LibraryData['categories'] }) {
  const { t } = useI18n()
  const hit = target && target !== NEW_SUBJECT ? local.find((c) => c.id === target) : undefined
  return (
    <span className={hit ? 'text-xs font-medium text-green-800' : 'text-xs font-medium text-accent-900'} data-testid="bundle-map-status">
      {hit
        ? t('bundle.map.reuse', { area: [hit.subjectPrefix, hit.name].filter(Boolean).join(' – ') })
        : t('bundle.map.create', { area: [prefix, name].filter(Boolean).join(' – ') })}
    </span>
  )
}

/** Read-only preview of what «Hent krav fra andre» will add: subject areas, requirements and package trees. */
export function BundlePreview({ bundle, contents, local }: { bundle: LibraryData; contents: BundleContents; local: LibraryData['categories'] }) {
  const { t, formatNumber } = useI18n()
  const latest = new Map<string, LibraryData['requirementVersions'][number]>()
  for (const v of bundle.requirementVersions) {
    const cur = latest.get(v.requirementId)
    if (!cur || v.versionNumber > cur.versionNumber) latest.set(v.requirementId, v)
  }
  const versionById = new Map(bundle.requirementVersions.map((v) => [v.id, v]))
  const areaOf = new Map(bundle.requirements.map((r) => [r.id, r.primarySubjectAreaId]))
  const areaName = (id: string) => {
    const c = bundle.categories.find((x) => x.id === id) ?? local.find((x) => x.id === id)
    return c ? [c.subjectPrefix, c.name].filter(Boolean).join(' – ') : ''
  }
  const isLocal = (id: string) => local.some((c) => c.id === id)
  const areas = [...new Set(bundle.requirements.map((r) => r.primarySubjectAreaId))]
  const packageVersions = bundle.packages.map((p) => ({
    p,
    v: [...bundle.packageVersions].filter((x) => x.packageId === p.id).sort((a, b) => b.versionNumber - a.versionNumber)[0],
  }))

  const Tree = ({ nodes, pkgAreas }: { nodes: PackageNode[]; pkgAreas: Set<string> }) => (
    <ul className="ml-4 list-disc">
      {nodes.map((n, i) =>
        n.kind === 'section' ? (
          <li key={i}>
            <span className="font-medium">{n.title}</span>
            {n.children.length > 0 && <Tree nodes={n.children} pkgAreas={pkgAreas} />}
          </li>
        ) : (
          <li key={i}>
            {versionById.get(n.requirementVersionId)?.title ?? t('bundle.preview.missing')}
            {pkgAreas.size > 1 && (
              <span className="text-xs text-neutral-700"> ({areaName(areaOf.get(versionById.get(n.requirementVersionId)?.requirementId ?? '') ?? '')})</span>
            )}
          </li>
        ),
      )}
    </ul>
  )

  return (
    <details className="min-w-0 rounded border border-neutral-300 bg-white p-3 text-sm" data-testid="bundle-preview">
      <summary className="cursor-pointer font-medium text-neutral-900">{t('bundle.preview.title')}</summary>
      <p className="mt-1 text-xs text-neutral-700">{t('bundle.preview.help', { source: contents.library.name })}</p>
      {areas.length === 0 && <p className="mt-2 text-neutral-700">{t('bundle.preview.empty')}</p>}
      {areas.map((a) => {
        const reqs = bundle.requirements.filter((r) => r.primarySubjectAreaId === a)
        return (
          <section key={a} className="mt-3 min-w-0" data-testid="bundle-preview-area">
            <h4 className="font-semibold text-neutral-900">
              {areaName(a)}{' '}
              <span className="text-xs font-normal text-neutral-700">
                ({isLocal(a) ? t('bundle.preview.existing') : t('bundle.preview.new')}, {t('bundle.count', { n: formatNumber(reqs.length) })})
              </span>
            </h4>
            <ul className="mt-1 flex flex-col gap-1">
              {reqs.slice(0, MAX_PER_SUBJECT).map((r) => {
                const v = latest.get(r.id)
                return (
                  <li key={r.id} className="min-w-0">
                    <details>
                      <summary className="cursor-pointer break-words">
                        {v && <ObligationBadge obligation={v.obligation} />} {r.code && <span className="font-mono text-xs">{r.code} </span>}
                        {v?.title}
                      </summary>
                      <p className="mt-1 whitespace-pre-wrap break-words text-neutral-800">{v?.text}</p>
                    </details>
                  </li>
                )
              })}
            </ul>
            {reqs.length > MAX_PER_SUBJECT && <p className="mt-1 text-xs text-neutral-700">{t('bundle.preview.more', { n: formatNumber(reqs.length - MAX_PER_SUBJECT) })}</p>}
          </section>
        )
      })}
      {packageVersions.length > 0 && (
        <section className="mt-3 min-w-0">
          <h4 className="font-semibold text-neutral-900">{t('bundle.select.packages')}</h4>
          {packageVersions.map(({ p, v }) => {
            const refs: string[] = []
            const walk = (ns: PackageNode[]) => ns.forEach((n) => (n.kind === 'section' ? walk(n.children) : refs.push(n.requirementVersionId)))
            walk(v?.items ?? [])
            const pkgAreas = new Set(refs.map((id) => areaOf.get(versionById.get(id)?.requirementId ?? '') ?? ''))
            return (
              <div key={p.id} className="mt-2 min-w-0" data-testid="bundle-preview-package">
                <p>
                  <span className="font-mono text-xs">{p.code}</span> {p.name}{' '}
                  <span className="text-xs text-neutral-700">({t('bundle.count', { n: formatNumber(refs.length) })})</span>
                </p>
                <Tree nodes={v?.items ?? []} pkgAreas={pkgAreas} />
              </div>
            )
          })}
        </section>
      )}
    </details>
  )
}
