import { useState, type FormEvent } from 'react'
import { createLibrary } from '../../modules/requirements'
import { DEMO_ENABLED, ENVIRONMENT, startDemoMode } from '../../core/environment'
import { useLibrary } from '../storage/LibraryContext'
import { Button, PageHeader, Panel, TextField } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { routeHref } from '../routing'
import { useAuthor } from '../settings/author'
import { IssueList } from './parts'
import { useOps } from './useOps'

/** First start: create the library and set the local author identity. */
export function FirstRun() {
  const { t } = useI18n()
  const { run, issues } = useOps()
  const [author, setAuthor] = useAuthor()
  const [name, setName] = useState('')
  const [prefix, setPrefix] = useState('')
  const [authorName, setAuthorName] = useState(author?.name ?? '')
  const [authorTitle, setAuthorTitle] = useState(author?.title ?? '')

  const { replaceAll } = useLibrary()
  const [demoBusy, setDemoBusy] = useState(false)
  const loadDemo = async () => {
    setDemoBusy(true)
    try {
      const { buildDemoLibrary, DEMO_AUTHOR } = await import('../../demo/demoLibrary')
      await replaceAll(buildDemoLibrary())
      if (!author) setAuthor(DEMO_AUTHOR)
    } finally {
      setDemoBusy(false)
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const ok = await run((_d, ctx) => createLibrary({ name, prefix: prefix.trim().toUpperCase() }, ctx))
    if (ok && (authorName.trim() || authorTitle.trim())) setAuthor({ name: authorName.trim(), title: authorTitle.trim() })
  }

  return (
    <>
      <PageHeader title={t('req.firstRun.title')} intro={t('req.firstRun.intro')} />
      <section
        aria-labelledby="start-title"
        className="mb-6 max-w-5xl rounded border border-neutral-300 bg-white p-4 dark:border-neutral-700 dark:bg-neutral-900"
        data-testid="start-card"
      >
        <h2 id="start-title" className="mb-3 text-lg font-semibold">
          {t('start.title')}
        </h2>
        <ol className="grid gap-4 md:grid-cols-3">
          <li className="flex flex-col gap-2">
            <p className="font-semibold">{t('start.create.title')}</p>
            <p className="text-sm">{t('start.create.text')}</p>
            <div className="mt-auto">
              <Button onClick={() => document.querySelector<HTMLInputElement>('#first-run-form input')?.focus()}>{t('start.create.action')}</Button>
            </div>
          </li>
          {ENVIRONMENT.kind !== 'invalid' && (
            <li className="flex flex-col gap-2" data-testid="demo-panel">
              <p className="font-semibold">{t('demo.title')}</p>
              {/* Production starts «Demomodus» (own storage, banner); previews and dev load the demo into their own store. */}
              <p className="text-sm">{DEMO_ENABLED ? t('demo.intro') : t('demo.mode.intro')}</p>
              <div className="mt-auto">
                <Button onClick={() => (DEMO_ENABLED ? void loadDemo() : startDemoMode())} disabled={demoBusy}>
                  {t('demo.load')}
                </Button>
              </div>
            </li>
          )}
          <li className="flex flex-col gap-2">
            <p className="font-semibold">{t('start.import.title')}</p>
            <p className="text-sm">{t('start.import.text')}</p>
            <div className="mt-auto">
              <a
                href={routeHref({ view: 'import-export' })}
                className="inline-block rounded border border-neutral-400 px-3 py-1.5 text-sm font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                {t('start.import.action')}
              </a>
            </div>
          </li>
        </ol>
      </section>
      <form id="first-run-form" onSubmit={submit} className="flex max-w-2xl flex-col gap-4" noValidate>
        <Panel title={t('settings.library.title')}>
          <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
            <TextField label={t('settings.library.name')} value={name} onChange={(e) => setName(e.target.value)} required autoComplete="off" />
            <TextField
              label={t('settings.library.prefix')}
              hint={t('settings.library.prefixHint')}
              value={prefix}
              onChange={(e) => setPrefix(e.target.value.toUpperCase())}
              required
              maxLength={10}
              autoComplete="off"
            />
          </div>
        </Panel>
        <Panel title={t('settings.author.title')}>
          <p className="mb-3 text-sm text-neutral-700">{t('settings.author.intro')}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label={t('settings.author.name')} value={authorName} onChange={(e) => setAuthorName(e.target.value)} autoComplete="name" />
            <TextField label={t('settings.author.role')} value={authorTitle} onChange={(e) => setAuthorTitle(e.target.value)} autoComplete="organization-title" />
          </div>
        </Panel>
        <IssueList issues={issues} />
        <div>
          <Button type="submit" variant="primary">
            {t('req.firstRun.create')}
          </Button>
        </div>
      </form>
    </>
  )
}
