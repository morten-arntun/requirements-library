// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Language, LibraryData, RequirementVersion } from '../../../src/core/models'
import { MemoryRepository } from '../../../src/storage/memoryRepository'
import { I18nProvider } from '../../../src/ui/i18n/I18nProvider'
import { RouteView } from '../../../src/ui/Router'
import { parseHash, routeHref, useHashRoute } from '../../../src/ui/routing'
import { setAuthor } from '../../../src/ui/settings/author'
import { LibraryProvider } from '../../../src/ui/storage/LibraryProvider'
import { useLibrary, type LibraryValue } from '../../../src/ui/storage/LibraryContext'
import { RepositoryProvider } from '../../../src/ui/storage/RepositoryProvider'
import { libraryFrom } from '../helpers/fixtures'

const downloads = vi.hoisted(() => [] as { name: string; text: string }[])
vi.mock('../../../src/ui/import-export/download', () => ({
  downloadTextFile: (name: string, text: string) => downloads.push({ name, text }),
}))

const id = (n: string) => `3f0c0000-1a2b-4c3d-8e4f-000000000${n}`
const GEN = id('008')

let lib: LibraryValue
function Probe() {
  lib = useLibrary()
  return null
}
function Routed() {
  return <RouteView route={useHashRoute()} />
}

function setup(lang: Language = 'en', data: LibraryData = libraryFrom('valid/backup-large.json')) {
  const repo = new MemoryRepository({ initialData: data })
  render(
    <I18nProvider initialLanguage={lang}>
      <RepositoryProvider repository={repo}>
        <LibraryProvider>
          <Probe />
          <Routed />
        </LibraryProvider>
      </RepositoryProvider>
    </I18nProvider>,
  )
  return repo
}

async function goTo(hash: string) {
  await act(async () => {
    window.location.hash = hash
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
}

/** Publish a new version of a requirement directly through apply() (validated). */
async function publishNewVersion(requirementId: string): Promise<RequirementVersion> {
  const versions = lib.data!.requirementVersions.filter((v) => v.requirementId === requirementId)
  const cur = versions.filter((v) => v.status === 'published').sort((a, b) => b.versionNumber - a.versionNumber)[0]
  const at = '2026-12-28T09:00:00Z'
  const next: RequirementVersion = {
    ...cur,
    id: crypto.randomUUID(),
    versionNumber: Math.max(...versions.map((v) => v.versionNumber)) + 1,
    title: 'Documentation language (revised)',
    text: `${cur.text} Revised wording.`,
    revisionComment: 'Clarified after review',
    createdAt: at,
    publishedAt: at,
    lastChange: at,
  }
  await act(async () => {
    const r = await lib.apply({ upsert: { requirementVersions: [next] } })
    expect(r.ok).toBe(true)
  })
  return next
}

const dialog = () => screen.getByRole('dialog')
const project = () => lib.data!.projects[0]
const baselines = () => lib.data!.projectBaselines.filter((b) => b.projectId === project().id).sort((a, b) => a.versionNumber - b.versionNumber)

async function createAndTakeIntoUse(user: ReturnType<typeof userEvent.setup>) {
  await goTo('#/projects')
  await user.click(await screen.findByRole('button', { name: 'New project' }))
  expect(within(dialog()).getByText(/Capital letters, digits, hyphens and underscores, at most 32/)).toBeTruthy()
  await user.type(within(dialog()).getByLabelText('Project code'), 'P-2027-014')
  await user.type(within(dialog()).getByLabelText('Name'), 'New town hall')
  await user.click(within(dialog()).getByRole('button', { name: 'Create project' }))
  await waitFor(() => expect(window.location.hash).toBe(`#/project/${project().code}`))
  expect(await screen.findByRole('heading', { level: 1, name: /P-2027-014.*New town hall/ })).toBeTruthy()

  // Take into use: the package shows which version will be used; the unpublished package cannot be chosen.
  const tender = screen.getByRole('checkbox', { name: /DEMO-TENDER-1/ })
  expect(screen.getByText(/Uses version 1, published 2026-11-01/)).toBeTruthy()
  expect((screen.getByRole('checkbox', { name: /EMPTY/ }) as HTMLInputElement).disabled).toBe(true)
  await user.click(tender)
  expect(screen.getByText('Requirements: 3 · Packages: 1')).toBeTruthy()
  await user.type(screen.getByLabelText('Revision comment'), 'Tender basis')
  await user.click(screen.getByRole('button', { name: 'Take into use' }))
  expect(await screen.findByText('Baseline 1 was published.')).toBeTruthy()
}

beforeEach(() => {
  localStorage.clear()
  window.location.hash = ''
  downloads.length = 0
})
afterEach(cleanup)

describe('project routes', () => {
  it('maps #/projects and #/project/<id>', () => {
    expect(parseHash('#/projects')).toEqual({ view: 'projects' })
    expect(parseHash('#/project/abc')).toEqual({ view: 'projects', id: 'abc' })
    expect(parseHash('#/project')).toEqual({ view: 'not-found', path: 'project' })
    expect(routeHref({ view: 'projects', id: 'a b' })).toBe('#/project/a%20b')
    expect(routeHref({ view: 'projects' })).toBe('#/projects')
  })
})

describe('projects view', () => {
  it('shows the empty list, rejects taken or invalid codes and unknown projects', async () => {
    setAuthor({ name: 'Kari' })
    setup()
    const user = userEvent.setup()
    await createAndTakeIntoUse(user)
    await goTo('#/projects')
    await user.click(await screen.findByRole('button', { name: 'New project' }))
    await user.type(within(dialog()).getByLabelText('Project code'), 'P-2027-014')
    await user.type(within(dialog()).getByLabelText('Name'), 'Copy')
    await user.click(within(dialog()).getByRole('button', { name: 'Create project' }))
    expect(within(dialog()).getByText(/The project code P-2027-014 is already in use/)).toBeTruthy()
    await user.clear(within(dialog()).getByLabelText('Project code'))
    await user.type(within(dialog()).getByLabelText('Project code'), 'p 1')
    await user.click(within(dialog()).getByRole('button', { name: 'Create project' }))
    expect(within(dialog()).getByText(/Use capital letters, digits, hyphens and underscores/)).toBeTruthy()
    expect(lib.data!.projects).toHaveLength(1)
    await goTo('#/project/nope')
    expect(screen.getByRole('heading', { level: 1, name: 'Project not found' })).toBeTruthy()
  })

  it('requires an author for taking into use and points to Settings', async () => {
    setup()
    const user = userEvent.setup()
    await goTo('#/projects')
    expect(await screen.findByText('No projects yet')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'New project' }))
    await user.type(within(dialog()).getByLabelText('Project code'), 'P-1')
    await user.type(within(dialog()).getByLabelText('Name'), 'Test')
    await user.click(within(dialog()).getByRole('button', { name: 'Create project' }))
    expect(await screen.findByText(/Set your name or role in Settings/)).toBeTruthy()
    expect(screen.getAllByRole('link', { name: 'Go to Settings' })[0].getAttribute('href')).toBe('#/settings')
    await user.click(screen.getByRole('checkbox', { name: /DEMO-TENDER-1/ }))
    await user.type(screen.getByLabelText('Revision comment'), 'Tender basis')
    await user.click(screen.getByRole('button', { name: 'Take into use' }))
    expect(lib.data!.projectBaselines).toHaveLength(0)
  })

  it('runs the full flow: take into use, review, accept/reject/deviation, publish, export and view the file', async () => {
    setAuthor({ name: 'Kari', title: 'Engineer' })
    setup()
    const user = userEvent.setup()
    await createAndTakeIntoUse(user)
    expect(baselines()).toHaveLength(1)
    expect(baselines()[0]).toMatchObject({ status: 'published', versionNumber: 1, packageVersionIds: [id('01a')] })

    // Library change seeded through apply(): a new published revision of GEN.
    const genNew = await publishNewVersion(GEN)
    await goTo('#/projects')
    const table = await screen.findByRole('table', { name: 'Projects' })
    const row = within(table).getAllByRole('row')[1]
    expect(row.textContent).toMatch(/P-2027-014New town hallBaseline 1.*Changes: 2/)
    // The package view links the project code.
    await goTo(`#/package/${id('018')}`)
    await user.selectOptions(await screen.findByLabelText('Package version'), id('01a'))
    await user.click(await screen.findByRole('button', { name: 'Used in projects (1)' }))
    expect((await within(dialog()).findByRole('link', { name: /P-2027-014/ })).getAttribute('href')).toBe(`#/project/${project().code}`)

    await user.click(within(dialog()).getAllByRole('button', { name: /Close/ })[0])
    await goTo(`#/project/${project().id}`)
    const counts = await screen.findByTestId('project-change-counts')
    expect(counts.textContent).toMatch(/New version2/)
    await user.click(screen.getByRole('button', { name: 'Start change review' }))
    expect(await screen.findByTestId('project-review-progress')).toHaveProperty('textContent', '0 of 2 decided')
    expect((screen.getByRole('button', { name: 'Publish baseline' }) as HTMLButtonElement).disabled).toBe(true)

    // Starting the review opens «Changes», one item at a time; the filter finds GEN.
    expect(screen.getByRole('tab', { name: /Changes/ }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByTestId('project-queue-position').textContent).toBe('Change 1 of 2')
    await user.type(screen.getByLabelText('Code or text contains'), 'revised')
    expect(screen.getByTestId('project-queue-position').textContent).toBe('Change 1 of 1')
    // GEN: word diff of old vs new, both revision comments; accept.
    expect(screen.getAllByText('Clarified after review').length).toBeGreaterThan(0)
    expect([...document.querySelectorAll('ins')].some((e) => /revised/i.test(e.textContent ?? ''))).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Accept' }))
    await user.click(screen.getByRole('button', { name: 'Save decision' }))
    expect(screen.getByText(/Enter a comment for the decision/)).toBeTruthy()
    await user.type(screen.getByLabelText('Comment'), 'Take the new wording')
    await user.click(screen.getByRole('button', { name: 'Save decision' }))
    await waitFor(() => expect(screen.getByTestId('project-review-progress').textContent).toBe('1 of 2 decided'))
    await user.clear(screen.getByLabelText('Code or text contains'))

    // The other updated item (the only open one): deviation without text is refused, then reject.
    await user.click(screen.getByRole('button', { name: 'Deviation' }))
    await user.type(screen.getByLabelText('Comment'), 'Keep the old one')
    await user.click(screen.getByRole('button', { name: 'Save decision' }))
    expect(screen.getByText(/Enter a deviation text/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Reject' }))
    await user.click(screen.getByRole('button', { name: 'Save decision' }))
    await waitFor(() => expect(screen.getByTestId('project-review-progress').textContent).toBe('2 of 2 decided'))

    expect(screen.getByText(/All changes are decided/)).toBeTruthy()
    // The overview shows one card per package.
    await user.click(screen.getByRole('tab', { name: 'Overview' }))
    expect(screen.getAllByTestId('project-package-card').length).toBeGreaterThan(0)
    // «Legg til avvik» on an unchanged entry.
    await user.click(screen.getByRole('tab', { name: 'Baselines and history' }))
    const entries = screen.getByRole('table', { name: 'Requirements in baseline 2' })
    const otsRow = within(entries)
      .getAllByRole('row')
      .find((r) => r.textContent?.includes('Remote access logging'))
    expect(otsRow).toBeTruthy()
    await user.click(within(otsRow!).getByRole('button', { name: 'Add deviation' }))
    await user.type(within(dialog()).getByLabelText('Deviation text'), 'Client accepts English manuals')
    await user.type(within(dialog()).getByLabelText('Comment'), 'Meeting 2026-12-20')
    await user.click(within(dialog()).getByRole('button', { name: 'Add deviation' }))
    await user.click(screen.getByRole('tab', { name: /Changes/ }))
    await waitFor(() => expect(screen.getByTestId('project-review-progress').textContent).toBe('3 of 3 decided'))
    await user.click(screen.getByRole('tab', { name: 'Baselines and history' }))

    // Publish.
    await user.click(screen.getByRole('button', { name: 'Publish baseline' }))
    await user.type(within(dialog()).getByLabelText('Revision comment'), 'Updated after library revision')
    await user.click(within(dialog()).getByRole('button', { name: 'Publish baseline' }))
    expect(await screen.findByText('Baseline 2 was published.')).toBeTruthy()
    const b2 = baselines()[1]
    expect(b2).toMatchObject({ status: 'published', versionNumber: 2, revisionComment: 'Updated after library revision' })
    expect(b2.entries.find((e) => e.requirementId === GEN)?.requirementVersionId).toBe(genNew.id)
    expect(b2.entries.find((e) => e.requirementId === id('00e'))?.requirementVersionId).toBe(id('00f'))
    const deviated = b2.items.find((i) => i.type === 'deviationOnly')!
    expect(deviated).toMatchObject({ decision: 'deviation', deviationText: 'Client accepts English manuals' })
    expect(within(screen.getByRole('table', { name: 'Requirements in baseline 2' })).getAllByText('Deviation').length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { name: 'Decisions' })).toBeTruthy()

    // Export the project file with earlier baselines.
    await user.click(screen.getByRole('button', { name: 'Export project file' }))
    await user.click(within(dialog()).getByRole('checkbox', { name: 'Include earlier baselines' }))
    await user.click(within(dialog()).getByRole('button', { name: 'Export project file' }))
    await waitFor(() => expect(downloads).toHaveLength(1))
    expect(downloads[0].name).toMatch(/^P-2027-014.*2.*\.json$/)
    const before = JSON.stringify(lib.data)

    // Open it read-only in the viewer: verified.
    await goTo('#/projects')
    await user.upload(await screen.findByTestId('project-file-input'), new File([downloads[0].text], downloads[0].name, { type: 'application/json' }))
    const viewer = await screen.findByTestId('project-file-viewer')
    expect(within(viewer).getByTestId('project-file-hash').textContent).toMatch(/Verified/)
    expect(within(viewer).getAllByText('Client accepts English manuals').length).toBeGreaterThan(0)
    expect(within(viewer).getAllByText('Read-only').length).toBeGreaterThan(0)
    expect(within(viewer).queryByRole('button', { name: /Add deviation|Publish|Accept|Discard/ })).toBeNull()
    await user.selectOptions(within(viewer).getByLabelText('Baseline'), baselines()[0].id)
    expect(within(viewer).getAllByText('Tender basis').length).toBeGreaterThan(0)
    await user.click(screen.getAllByRole('button', { name: 'Close project file' })[0])

    // A tampered file shows the warning; nothing is written to the library.
    const doc = JSON.parse(downloads[0].text)
    doc.projectBaselines.find((b: { versionNumber: number }) => b.versionNumber === 2).items[0].comment = 'Edited by hand'
    await user.upload(await screen.findByTestId('project-file-input'), new File([JSON.stringify(doc)], 'tampered.json', { type: 'application/json' }))
    expect((await screen.findByTestId('project-file-hash')).textContent).toMatch(/Modified outside the app/)
    expect(JSON.stringify(lib.data)).toBe(before)
  })

  it('discards a draft and keeps the published baseline', async () => {
    setAuthor({ name: 'Kari' })
    setup()
    const user = userEvent.setup()
    await createAndTakeIntoUse(user)
    await user.click(screen.getByRole('button', { name: 'Start change review' }))
    await screen.findByTestId('project-review-progress')
    await user.click(screen.getByRole('button', { name: 'Discard draft' }))
    await user.click(within(dialog()).getByRole('button', { name: 'Discard draft' }))
    await waitFor(() => expect(baselines()).toHaveLength(1))
    expect(screen.getByRole('button', { name: 'Start change review' })).toBeTruthy()
  })

  it('uses Norwegian labels', async () => {
    setAuthor({ name: 'Kari' })
    setup('nb-NO')
    await goTo('#/projects')
    expect(await screen.findByRole('heading', { level: 1, name: 'Prosjekter' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Nytt prosjekt' })).toBeTruthy()
    expect(screen.getByText('Åpne prosjektfil')).toBeTruthy()
  })
})
