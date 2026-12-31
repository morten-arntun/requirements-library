import { useEffect, useState } from 'react'
import { Button, Dialog } from '../components'
import { useI18n } from '../i18n/I18nContext'

/** dist/preview-info.json, written by scripts/local-pr.mjs (docs/pr-previews.md). */
export interface PreviewBuildInfo {
  pr: number
  commit: string
  title: string
  description?: string
  url?: string
  branch?: string
  author?: string
  builtAt?: string
  changesets?: { level: string; summary: string }[]
  commits?: { hash: string; subject: string }[]
  changelog?: string
}

export function usePreviewInfo(enabled: boolean): PreviewBuildInfo | undefined {
  const [info, setInfo] = useState<PreviewBuildInfo>()
  useEffect(() => {
    if (!enabled) return
    let live = true
    fetch('./preview-info.json', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : undefined))
      .then((j) => live && j && setInfo(j as PreviewBuildInfo))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [enabled])
  return info
}

/** Light cleanup of GitHub markdown for plain-text display: bold, inline code and heading marks. */
const plain = (s: string) =>
  s
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-sm font-semibold text-neutral-900">{title}</h3>
      {children}
    </section>
  )
}

/** «Endringsinfo»: what this PR build is, its changesets and commits, and the changelog. */
export function PreviewInfoButton({ info }: { info: PreviewBuildInfo }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)} data-testid="preview-info-open">
        {t('preview.info.open')}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t('preview.info.title', { number: info.pr })}
        footer={<Button onClick={() => setOpen(false)}>{t('action.close')}</Button>}
      >
        <div className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto text-left text-sm font-normal" data-testid="preview-info">
          <div>
            <p className="text-base font-semibold text-neutral-900">{info.title}</p>
            <p className="text-xs text-neutral-700">
              {[info.branch, info.commit.slice(0, 7), info.author, info.builtAt && t('preview.info.built', { at: new Date(info.builtAt).toLocaleString('sv-SE') })]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {info.url && (
              <a href={info.url} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-accent-700 underline underline-offset-2">
                {t('preview.info.github')}
              </a>
            )}
          </div>
          <Section title={t('preview.info.description')}>
            <p className="whitespace-pre-wrap text-neutral-800">{info.description ? plain(info.description) : t('preview.info.noDescription')}</p>
          </Section>
          <Section title={t('preview.info.changesets')}>
            {info.changesets?.length ? (
              <ul className="flex flex-col gap-1.5">
                {info.changesets.map((c, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="h-fit shrink-0 rounded border border-neutral-300 bg-neutral-50 px-1.5 text-xs font-medium text-neutral-800">{c.level}</span>
                    <span className="whitespace-pre-wrap text-neutral-800">{plain(c.summary)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-neutral-700">{t('preview.info.noChangesets')}</p>
            )}
          </Section>
          {info.commits?.length ? (
            <Section title={t('preview.info.commits', { count: info.commits.length })}>
              <ul className="flex flex-col gap-0.5">
                {info.commits.map((c) => (
                  <li key={c.hash} className="text-neutral-800">
                    <code className="text-xs text-neutral-600">{c.hash}</code> {c.subject}
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
          {info.changelog ? (
            <Section title={t('preview.info.changelog')}>
              <pre className="max-h-64 overflow-auto rounded border border-neutral-200 bg-neutral-50 p-2 font-sans text-xs whitespace-pre-wrap text-neutral-800">
                {info.changelog}
              </pre>
            </Section>
          ) : null}
        </div>
      </Dialog>
    </>
  )
}
