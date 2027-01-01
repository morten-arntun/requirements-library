import { useState, type FormEvent } from 'react'
import { createLibrary } from '../../modules/requirements'
import { ENVIRONMENT, startDemoMode } from '../../core/environment'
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
  const [organization, setOrganization] = useState('')
  const [authorName, setAuthorName] = useState(author?.name ?? '')
  const [authorTitle, setAuthorTitle] = useState(author?.title ?? '')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const ok = await run((_d, ctx) => createLibrary({ name, prefix: prefix.trim().toUpperCase(), organization }, ctx))
    if (ok && (authorName.trim() || authorTitle.trim())) setAuthor({ name: authorName.trim(), title: authorTitle.trim() })
  }

  return (
    <>
      <PageHeader title={t('req.firstRun.title')} intro={t('req.firstRun.intro')} />
      <section aria-labelledby="start-title" className="mb-6 max-w-5xl rounded border border-accent-200 bg-accent-50 p-4 text-accent-900" data-testid="start-card">
        <h2 id="start-title" className="mb-3 text-lg font-semibold text-accent-800">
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
              {/* «Demomodus»: own storage and banner in every build, never mixed with the real library. */}
              <p className="text-sm">{t('demo.mode.intro')}</p>
              <div className="mt-auto">
                <Button onClick={() => startDemoMode()}>{t('demo.load')}</Button>
              </div>
            </li>
          )}
          <li className="flex flex-col gap-2">
            <p className="font-semibold">{t('start.import.title')}</p>
            <p className="text-sm">{t('start.import.text')}</p>
            <div className="mt-auto">
              <a
                href={routeHref({ view: 'import-export' })}
                className="inline-flex h-9 items-center rounded border border-neutral-300 bg-white px-3.5 text-sm font-medium text-neutral-900 hover:bg-neutral-100"
              >
                {t('start.import.action')}
              </a>
            </div>
          </li>
        </ol>
        <p className="mt-4 text-sm">
          {t('start.help')}{' '}
          <a href={routeHref({ view: 'settings', tab: 'help' })} className="font-medium text-accent-800 underline underline-offset-2">
            {t('start.helpLink')}
          </a>
        </p>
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
          <div className="mt-3">
            <TextField
              label={t('settings.library.organization')}
              hint={t('settings.library.organizationHint')}
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              autoComplete="organization"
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
