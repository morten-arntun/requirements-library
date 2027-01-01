import { useState, type ReactNode } from 'react'
import type { PackageNode, RequirementVersion } from '../../core/models'
import { blockedFigures } from '../../import-export/figures'
import { formatDate } from '../../core/time'
import { buildPackageDocument, type DocNode } from '../../modules/documents'
import { findPackage, packageVersionsOf, resolveReference } from '../../modules/packages'
import { Button, EmptyState, PAGE_TITLE_ID, PageHeader, cx } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { Blocks, ReferencedText } from '../requirements/Blocks'
import { SourceReference } from '../requirements/parts'
import { routeHref } from '../routing'
import { slugFor } from '../slugs'
import { useLibrary } from '../storage/LibraryContext'

type Heading = 'h2' | 'h3' | 'h4' | 'h5' | 'h6'
const heading = (depth: number) => `h${Math.min(depth + 1, 6)}` as Heading

/**
 * Readable document for one package version: preview on screen, browser print / Save as PDF.
 * Tables are numbered across the selected requirements; references follow the numbers.
 */
export function PackageDocument({ id, versionNumber }: { id: string; versionNumber: number }) {
  const { t, language } = useI18n()
  const { data, loading } = useLibrary()
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set())
  const [word, setWord] = useState<{ busy?: boolean; file?: string; error?: string }>({})

  if (loading) return <p className="text-sm text-neutral-700">{t('ui.loading')}</p>
  const pkg = data && findPackage(data, id)
  const pv = data && pkg && packageVersionsOf(data, pkg.id).find((v) => v.versionNumber === versionNumber)
  const back = (
    <a href={routeHref(slugFor(data, { view: 'packages', id }))} className="text-sm font-medium text-accent-700 underline underline-offset-2">
      ← {t('doc.back')}
    </a>
  )
  if (!data || !pkg || !pv)
    return (
      <>
        <PageHeader title={t('pkg.notFoundTitle')} />
        <EmptyState description={t('pkg.notFound')} action={back} />
      </>
    )

  const doc = buildPackageDocument(data, pv, excluded)
  const hasBlocks = (nodes: DocNode[]): boolean =>
    nodes.some((n) => (n.kind === 'section' ? hasBlocks(n.children) : (n.version?.contentBlocks?.length ?? 0) > 0))

  const toggle = (key: string, on: boolean) => {
    const next = new Set(excluded)
    if (on) next.delete(key)
    else next.add(key)
    setExcluded(next)
  }
  const allKeys: string[] = []
  const choices = (items: PackageNode[], base: string, depth: number): ReactNode[] =>
    items.map((n, i) => {
      const key = base ? `${base}.${i}` : String(i)
      if (n.kind === 'section')
        return (
          <li key={key}>
            <span className="font-medium">{n.title}</span>
            <ul className="ml-4">{choices(n.children, key, depth + 1)}</ul>
          </li>
        )
      allKeys.push(key)
      const r = resolveReference(data, n.requirementVersionId)
      return (
        <li key={key}>
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" className="size-4 accent-accent-700" checked={!excluded.has(key)} onChange={(e) => toggle(key, e.target.checked)} />
            <span className="font-mono text-xs">{r.code ?? '—'}</span> <span>{r.title}</span>
          </label>
        </li>
      )
    })
  const choiceList = choices(pv.items, '', 1)

  const render = (nodes: DocNode[], depth = 1): ReactNode =>
    nodes.map((n) => {
      if (n.kind === 'section') {
        const H = heading(n.depth)
        return (
          <section key={n.key} className="mt-6 first:mt-0">
            <H className={cx('font-semibold break-after-avoid', n.depth === 1 ? 'text-lg' : 'text-base')}>{n.title}</H>
            {render(n.children, n.depth + 1)}
          </section>
        )
      }
      const v = n.version
      if (!v)
        return (
          <p key={n.key} className="mt-4">
            <mark className="bg-amber-100 text-amber-950">[{t('doc.missingRequirement')}]</mark>
          </p>
        )
      const H = heading(depth)
      return (
        <article key={n.key} className="doc-requirement mt-4 border-t border-neutral-200 pt-3">
          <H className="font-semibold break-after-avoid">
            <span className="font-mono">{n.code ?? t('status.draft')}</span> – {v.title}
          </H>
          <p className="mt-0.5 text-xs text-neutral-700">
            {t('req.field.obligation')}: {t(`obligation.${v.obligation}`)} · {t('req.field.verificationMethod')}: {t(`verification.${v.verificationMethod ?? 'unspecified'}`)} · {t('req.history.version', { n: v.versionNumber })}
          </p>
          <ReferencedText version={v} numbers={n.numbers} className="mt-2 text-sm leading-relaxed" />
          <Blocks version={v} numbers={n.numbers} />
          {v.sourceReference && (
            <p className="mt-1 text-xs text-neutral-700">
              {t('req.field.sourceReference')}: <SourceReference value={v.sourceReference} />
            </p>
          )}
        </article>
      )
    })

  const selected = allKeys.length - excluded.size
  const versionsIn = (nodes: DocNode[]): RequirementVersion[] =>
    nodes.flatMap((n) => (n.kind === 'section' ? versionsIn(n.children) : n.version ? [n.version] : []))
  const blocked = blockedFigures(data, versionsIn(doc))

  const exportWord = async () => {
    setWord({ busy: true })
    try {
      const { packageDocx, rasteriseSvg } = await import('../../import-export/docx')
      const figures = new Map<string, Awaited<ReturnType<typeof rasteriseSvg>>>()
      for (const v of versionsIn(doc)) for (const b of v.contentBlocks ?? []) if (b.type === 'illustration' && !figures.has(b.id)) figures.set(b.id, await rasteriseSvg(b.content))
      const status = pv.status === 'published' && pv.publishedAt ? `${t('status.published')} ${formatDate(pv.publishedAt)}` : t('doc.draftNotice')
      const blob = await packageDocx({ pkg, pv, doc, organization: data.library.organization, t: t as never, figures, status, language })
      const file = `${pkg.code}-v${pv.versionNumber}.docx`
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = file
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      setWord({ file })
    } catch (err) {
      setWord({ error: t('doc.wordFailed', { message: err instanceof Error ? err.message : String(err) }) })
    }
  }

  return (
    <>
      <div className="mb-2 print:hidden">{back}</div>
      <div className="mb-4 flex flex-col gap-3 rounded border border-neutral-200 bg-white p-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={blocked.length > 0} onClick={() => window.print()}>
            {t('doc.print')}
          </Button>
          <Button disabled={blocked.length > 0 || word.busy} onClick={() => void exportWord()} data-testid="doc-word">
            {word.busy ? t('doc.wordBusy') : t('doc.word')}
          </Button>
          <span className="text-sm text-neutral-700">{t('doc.selected', { n: selected, total: allKeys.length })}</span>
        </div>
        {word.file && <p role="status" className="text-sm text-green-800">{t('doc.wordDone', { file: word.file })}</p>}
        {word.error && <p role="alert" className="text-sm font-medium text-red-700">{word.error}</p>}
        {blocked.length > 0 && (
          <p role="alert" className="rounded border border-amber-400 bg-amber-50 p-2 text-sm text-amber-950">
            {t('svg.document.blocked')} {t('svg.export.blocked', { items: blocked.join(', ') })}
          </p>
        )}
        <details>
          <summary className="cursor-pointer text-sm font-medium">{t('doc.selection')}</summary>
          <p className="mt-1 text-xs text-neutral-700">{t('doc.selectionHelp')}</p>
          <div className="mt-2 flex gap-2">
            <Button size="sm" onClick={() => setExcluded(new Set())}>
              {t('doc.selectAll')}
            </Button>
            <Button size="sm" onClick={() => setExcluded(new Set(allKeys))}>
              {t('doc.selectNone')}
            </Button>
          </div>
          <ul className="mt-2 space-y-1 text-sm">{choiceList}</ul>
        </details>
      </div>

      <div className={cx('doc rounded border border-neutral-200 bg-white p-6 print:border-0 print:p-0', blocked.length > 0 && 'print:hidden')}>
        <header className="mb-4 border-b border-neutral-300 pb-3">
          <p className="font-mono text-sm text-neutral-700">{pkg.code}</p>
          <h1 id={PAGE_TITLE_ID} tabIndex={-1} className="text-xl font-semibold focus:outline-none">{pkg.name}</h1>
          <p className="text-sm text-neutral-700">
            {t('pkg.versionLabel', { n: pv.versionNumber })} –{' '}
            {pv.status === 'published' && pv.publishedAt ? `${t('status.published')} ${formatDate(pv.publishedAt)}` : t('doc.draftNotice')}
          </p>
          {(data.library.organization || pv.responsibleUnit) && (
            <p className="text-sm text-neutral-700" data-testid="doc-owner">
              {[data.library.organization, pv.responsibleUnit && `${t('pkg.meta.unit')}: ${pv.responsibleUnit}`].filter(Boolean).join(' · ')}
            </p>
          )}
          {pkg.description && <p className="mt-2 text-sm whitespace-pre-wrap">{pkg.description}</p>}
          {hasBlocks(doc) && <p className="mt-2 text-xs text-neutral-700">{t('req.block.help')}</p>}
        </header>
        {doc.length ? render(doc) : <p className="text-sm text-neutral-700">{t('doc.empty')}</p>}
      </div>
    </>
  )
}
