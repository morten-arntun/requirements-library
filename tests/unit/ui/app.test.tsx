// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../../src/App'
import { MemoryRepository } from '../../../src/storage/memoryRepository'
import { useContext } from 'react'
import { I18nProvider } from '../../../src/ui/i18n/I18nProvider'
import { AppShell } from '../../../src/ui/layout/AppShell'
import { RepositoryContext, useRepository, type RepositoryValue } from '../../../src/ui/storage/RepositoryContext'
import { RepositoryProvider } from '../../../src/ui/storage/RepositoryProvider'
import { libraryFrom } from '../helpers/fixtures'

const seeded = () => new MemoryRepository({ initialData: libraryFrom('valid/backup-minimal.json') })

beforeEach(() => {
  localStorage.clear()
  window.location.hash = ''
})
afterEach(cleanup)

async function goTo(hash: string) {
  await act(async () => {
    window.location.hash = hash
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
}

describe('language', () => {
  it('defaults to Norwegian and switches to English', async () => {
    const user = userEvent.setup()
    render(<App repository={seeded()} />)
    expect(document.documentElement.lang).toBe('nb')
    const nav = screen.getByRole('navigation', { name: 'Hovednavigasjon' })
    expect(within(nav).getByRole('link', { name: 'Kravpakker' })).toBeTruthy()
    expect(await screen.findByRole('heading', { level: 1, name: 'Bibliotek' })).toBeTruthy()

    await user.selectOptions(screen.getByLabelText('Språk'), 'en')

    expect(document.documentElement.lang).toBe('en')
    expect(document.title).toBe('Requirements Library')
    const navEn = screen.getByRole('navigation', { name: 'Main navigation' })
    expect(within(navEn).getByRole('link', { name: 'Packages' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Library' })).toBeTruthy()
    expect(screen.getByLabelText('Language')).toBeTruthy()
    expect(localStorage.getItem('reqlib.language')).toBe('en')
  })

  it('restores the stored language', async () => {
    localStorage.setItem('reqlib.language', 'en')
    render(<App repository={seeded()} />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Library' })).toBeTruthy()
    expect(document.documentElement.lang).toBe('en')
  })
})

describe('navigation', () => {
  it('has no Requirement entry in the main navigation', () => {
    render(<App repository={new MemoryRepository()} initialLanguage="en" />)
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual(['Library', 'Review', 'Packages', 'Projects', 'Import/Export', 'Settings'])
  })

  it('shows the first-run form for an empty store', async () => {
    render(<App repository={new MemoryRepository()} initialLanguage="en" />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Create your library' })).toBeTruthy()
  })

  const cases: [string, string, string][] = [
    ['#/library', 'Library', 'Library'],
    ['#/requirement', 'Library', 'Requirement'],
    ['#/packages', 'Packages', 'Packages'],
    ['#/projects', 'Projects', 'Projects'],
    ['#/import-export', 'Import/Export', 'Import/Export'],
    ['#/settings', 'Settings', 'Settings'],
  ]
  it.each(cases)('%s shows its view and marks the nav link', async (hash, linkName, heading) => {
    render(<App repository={seeded()} initialLanguage="en" />)
    await goTo(hash)
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeTruthy()
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    expect(within(nav).getByRole('link', { name: linkName }).getAttribute('aria-current')).toBe('page')
    expect(within(nav).getAllByRole('link').filter((a) => a.getAttribute('aria-current'))).toHaveLength(1)
  })

  it('nav links use hash URLs and focus moves to the view heading', async () => {
    render(<App repository={new MemoryRepository()} initialLanguage="en" />)
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    for (const a of within(nav).getAllByRole('link')) expect(a.getAttribute('href')).toMatch(/^#\//)
    await goTo('#/settings')
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Settings' }))
  })

  it('shows a requirement id from the hash and a not-found view for unknown paths', async () => {
    render(<App repository={new MemoryRepository()} initialLanguage="en" />)
    await goTo('#/requirement/NFK-SD-0042')
    expect(await screen.findByText('There is no requirement with ID NFK-SD-0042 in this library.')).toBeTruthy()
    await goTo('#/nope')
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeTruthy()
  })
})

describe('storage status', () => {
  it('shows "never" and no warning for an untouched store', async () => {
    render(<App repository={new MemoryRepository()} initialLanguage="en" />)
    const status = await screen.findByRole('region', { name: 'Storage status' })
    expect(within(status).getAllByText('Never')).toHaveLength(2)
    expect(within(status).queryByText('No')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('warns about unexported changes and clears the warning after export', async () => {
    const repo = new MemoryRepository({
      initialStatus: { lastSavedAt: '2026-12-27T19:08:00Z', lastExportedAt: '2026-12-01T08:00:00Z', changedSinceExport: true },
    })
    let ctx: RepositoryValue | null = null
    function Probe() {
      ctx = useContext(RepositoryContext)
      return null
    }
    function Shell() {
      const { status } = useRepository()
      return (
        <AppShell route={{ view: 'library' }} status={status}>
          <Probe />
        </AppShell>
      )
    }
    render(
      <I18nProvider initialLanguage="en">
        <RepositoryProvider repository={repo}>
          <Shell />
        </RepositoryProvider>
      </I18nProvider>,
    )
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('The browser store is not a backup')
    expect(within(alert).getByRole('link', { name: 'Export backup' }).getAttribute('href')).toBe('#/import-export')
    const status = screen.getByRole('region', { name: 'Storage status' })
    expect(within(status).getByText(/^2026-12-27 \d\d:08:00$/)).toBeTruthy()
    expect(within(status).getByText(/^2026-12-01 \d\d:00:00$/)).toBeTruthy()
    expect(within(status).queryByText(/Yes/)).toBeNull()

    await act(async () => {
      await ctx!.repository.markExported('2026-12-28T10:00:00Z')
    })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(within(status).getByText(/^2026-12-28 \d\d:00:00$/)).toBeTruthy()
  })

  it('shows the warning in Norwegian', async () => {
    const repo = new MemoryRepository({ initialStatus: { changedSinceExport: true } })
    render(<App repository={repo} />)
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Nettleserlageret er ikke en sikkerhetskopi')
  })
})
