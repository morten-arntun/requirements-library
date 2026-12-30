// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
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
import { withProject } from '../helpers/projects'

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
    revisionComment: 'Clarified',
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

beforeEach(() => {
  localStorage.clear()
  window.location.hash = ''
})
afterEach(cleanup)

describe('package routes', () => {
  it('maps #/package/<id> to the packages view', () => {
    expect(parseHash('#/package/abc')).toEqual({ view: 'packages', id: 'abc' })
    expect(parseHash('#/package')).toEqual({ view: 'not-found', path: 'package' })
    expect(routeHref({ view: 'packages', id: 'a b' })).toBe('#/package/a%20b')
    expect(parseHash(routeHref({ view: 'packages', id: 'a b' }))).toEqual({ view: 'packages', id: 'a b' })
    expect(routeHref({ view: 'packages' })).toBe('#/packages')
  })
})

describe('packages view', () => {
  it('shows errors for a taken package code and unknown packages', async () => {
    setAuthor({ name: 'Kari' })
    setup()
    const user = userEvent.setup()
    await goTo('#/packages')
    await user.click(await screen.findByRole('button', { name: 'New package' }))
    await user.type(within(dialog()).getByLabelText('Package code'), 'DEMO-TENDER-1')
    await user.type(within(dialog()).getByLabelText('Name'), 'Copy')
    await user.click(within(dialog()).getByRole('button', { name: 'Create package' }))
    expect(within(dialog()).getByText('The package code DEMO-TENDER-1 is already in use.')).toBeTruthy()
    expect(lib.data!.packages).toHaveLength(2)
    await goTo('#/package/nope')
    expect(screen.getByRole('heading', { level: 1, name: 'Package not found' })).toBeTruthy()
  })

  it('lists packages with latest version and status', async () => {
    setup()
    await goTo('#/packages')
    const table = await screen.findByRole('table', { name: 'Requirement packages' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringMatching(/^DEMO-TENDER-1Tender package.*Version 2Draft/),
      expect.stringMatching(/^EMPTYEmpty package/),
    ])
    expect(within(rows[0]).getByRole('link', { name: 'DEMO-TENDER-1' }).getAttribute('href')).toBe('#/package/DEMO-TENDER-1')
  })

  it('requires an author and points to Settings', async () => {
    setup()
    await goTo('#/packages')
    expect((await screen.findByRole('button', { name: 'New package' })).hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('link', { name: 'Go to Settings' }).getAttribute('href')).toBe('#/settings')
    await goTo(`#/package/${id('018')}`)
    expect((await screen.findByRole('button', { name: 'Publish package version' })).hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('link', { name: 'Go to Settings' })).toBeTruthy()
  })

  it('shows a published version read-only with date and comment', async () => {
    setAuthor({ name: 'Kari' })
    setup()
    await goTo(`#/package/${id('018')}`)
    const user = userEvent.setup()
    await user.selectOptions(await screen.findByLabelText('Package version'), id('01a'))
    expect(screen.getByText('Issued for tender')).toBeTruthy()
    expect(screen.getAllByText('2026-11-01', { selector: 'dd' })).toHaveLength(2)
    expect(screen.getByText('This package version is published and can never be changed.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Move|Remove|Update/ })).toBeNull()
    expect(screen.getByText(/2 references have a newer published requirement version\..*Create a revision/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Open draft' })).toBeTruthy()
  })

  it('create -> sections and references -> publish -> new requirement version -> revision -> update all', async () => {
    setAuthor({ name: 'Kari Tester', title: 'Engineer' })
    setup()
    const user = userEvent.setup()
    await goTo('#/packages')

    // Create package (validation first)
    await user.click(await screen.findByRole('button', { name: 'New package' }))
    await user.type(within(dialog()).getByLabelText('Package code'), 'tender-2027')
    await user.click(within(dialog()).getByRole('button', { name: 'Create package' }))
    expect(within(dialog()).getByText('A name is required.')).toBeTruthy()
    await user.type(within(dialog()).getByLabelText('Name'), 'Tender 2027')
    await user.click(within(dialog()).getByRole('button', { name: 'Create package' }))
    const heading = await screen.findByRole('heading', { level: 1, name: /TENDER-2027\s*Tender 2027/ })
    expect(heading).toBeTruthy()
    const pkg = lib.data!.packages.find((p) => p.code === 'TENDER-2027')!
    expect(window.location.hash).toBe(`#/package/${pkg.code}`)
    expect(screen.getByText('Add a section or a requirement to get started.')).toBeTruthy()

    // Add a section and references
    await user.click(screen.getByRole('button', { name: '+ Add section' }))
    await user.type(within(dialog()).getByLabelText('Section title'), 'General')
    await user.click(within(dialog()).getByRole('button', { name: 'Add' }))
    expect(screen.getByRole('heading', { level: 3, name: 'General' })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Add requirement to General' }))
    await user.type(within(dialog()).getByLabelText('Search requirements'), 'documentation')
    await user.click(within(dialog()).getByRole('button', { name: 'Add DEMO-GEN-0001' }))
    expect(within(dialog()).getByText('DEMO-GEN-0001 was added.')).toBeTruthy()
    expect(within(dialog()).getByText('No matching requirements.')).toBeTruthy()
    await user.click(within(dialog()).getAllByRole('button', { name: 'Close' })[1])

    await user.click(screen.getByRole('button', { name: '+ Add requirement' }))
    await user.click(within(dialog()).getByRole('button', { name: 'Add DEMO-OTS-0001' }))
    await user.click(within(dialog()).getAllByRole('button', { name: 'Close' })[1])
    expect(screen.getAllByTestId('pkg-ref').map((r) => r.textContent)).toEqual([
      expect.stringContaining('DEMO-GEN-0001v2'),
      expect.stringContaining('DEMO-OTS-0001v3'),
    ])

    // Reorder: move the top-level reference above the section
    await user.click(screen.getByRole('button', { name: 'Move DEMO-OTS-0001 up' }))
    expect(lib.data!.packageVersions.find((v) => v.packageId === pkg.id)!.items[0]).toMatchObject({ kind: 'requirement' })

    // Publish: comment required
    await user.click(screen.getByRole('button', { name: 'Publish package version' }))
    await user.click(within(dialog()).getByRole('button', { name: 'Publish version' }))
    expect(within(dialog()).getByText('A revision comment is required.')).toBeTruthy()
    await user.type(within(dialog()).getByLabelText('Revision comment'), 'Issued for tender')
    await user.click(within(dialog()).getByRole('button', { name: 'Publish version' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText('This package version is published and can never be changed.')).toBeTruthy()
    expect(screen.getByText('Issued for tender')).toBeTruthy()
    const v1 = structuredClone(lib.data!.packageVersions.find((v) => v.packageId === pkg.id)!)
    expect(v1).toMatchObject({ status: 'published', revisionComment: 'Issued for tender', author: { name: 'Kari Tester', title: 'Engineer' } })
    expect(screen.queryByText(/newer published requirement version/)).toBeNull()

    // A requirement gets a new published version -> warning on the published version
    const gen3 = await publishNewVersion(GEN)
    expect(screen.getByText(/1 reference has a newer published requirement version\./)).toBeTruthy()
    expect(screen.getByText('⚠ Newer version 3 available')).toBeTruthy()
    expect(lib.data!.packageVersions.find((v) => v.id === v1.id)).toEqual(v1)

    // Revision as a copy; update all with confirmation
    await user.click(screen.getByRole('button', { name: 'Create revision' }))
    expect((screen.getByLabelText('Package version') as HTMLSelectElement).selectedOptions[0].textContent).toBe('Version 2 – Draft')
    expect(screen.queryByRole('button', { name: 'Create revision' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Update all' }))
    expect(within(dialog()).getByRole('heading', { name: 'Are you sure?' })).toBeTruthy()
    expect(within(dialog()).getByText('1 reference will be changed to the newest published requirement version.')).toBeTruthy()
    // Cancel keeps everything
    await user.click(within(dialog()).getByRole('button', { name: 'Cancel' }))
    expect(screen.getByText('⚠ Newer version 3 available')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Update all' }))
    await user.click(within(dialog()).getByRole('button', { name: 'Update 1' }))
    expect(screen.getByText('1 reference was updated.')).toBeTruthy()
    expect(screen.queryByText(/Newer version/)).toBeNull()
    expect(screen.getAllByTestId('pkg-ref')[1].textContent).toContain('DEMO-GEN-0001v3')

    const versions = lib.data!.packageVersions.filter((v) => v.packageId === pkg.id).sort((a, b) => a.versionNumber - b.versionNumber)
    expect(versions[0]).toEqual(v1)
    expect(versions[1]).toMatchObject({ versionNumber: 2, status: 'draft' })
    expect(JSON.stringify(versions[1].items)).toContain(gen3.id)
    expect(JSON.stringify(versions[0].items)).not.toContain(gen3.id)
  })

  it('updates a single reference and moves sections within the depth limit', async () => {
    setAuthor({ title: 'Engineer' })
    const data = libraryFrom('valid/backup-large.json')
    data.packageVersions = data.packageVersions.filter((v) => v.id !== id('01b'))
    setup('en', data)
    const user = userEvent.setup()
    await goTo(`#/package/${id('018')}`)
    await user.click(await screen.findByRole('button', { name: 'Create revision' }))
    expect(screen.getByText(/2 references have a newer/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Update DEMO-GEN-0001 to version 2' }))
    expect(screen.getByText(/1 reference has a newer/)).toBeTruthy()
    // Move targets respect the depth limit: Network (2 levels) fits into General, Security (3 levels) fits nowhere else
    const select = screen.getByLabelText('Move Network to') as HTMLSelectElement
    expect([...select.options].map((o) => o.textContent)).toEqual(['Move to…', 'Top level', 'General'])
    expect(screen.queryByLabelText('Move Security to')).toBeNull()
    await user.selectOptions(select, '1')
    expect(screen.getByRole('heading', { level: 4, name: 'Network' }).closest('section')!.parentElement!.closest('section')!.querySelector('h3')!.textContent).toBe('General')
  })

  it('uses Norwegian texts', async () => {
    setAuthor({ name: 'Kari' })
    setup('nb-NO')
    const user = userEvent.setup()
    await goTo(`#/package/${id('018')}`)
    expect(await screen.findByRole('button', { name: 'Publiser pakkeversjon' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Publiser pakkeversjon' }))
    expect(within(dialog()).getByRole('heading', { name: 'Publiser pakkeversjon 2' })).toBeTruthy()
    await user.click(within(dialog()).getByRole('button', { name: 'Avbryt' }))
    await publishNewVersion(GEN)
    await user.click(screen.getByRole('button', { name: 'Oppdater alle' }))
    expect(within(dialog()).getByRole('heading', { name: 'Er du sikker?' })).toBeTruthy()
    expect(within(dialog()).getByText('1 referanse blir endret til nyeste publiserte kravversjon.')).toBeTruthy()
  })
})

describe('package versioning', () => {
  it('discards a draft after confirmation and shows the published version again', async () => {
    setAuthor({ name: 'Kari' })
    setup()
    const user = userEvent.setup()
    await goTo(`#/package/${id('018')}`)
    await user.click(await screen.findByRole('button', { name: 'Discard draft' }))
    expect(within(dialog()).getByRole('heading', { name: 'Discard draft?' })).toBeTruthy()
    expect(within(dialog()).getByText('Version 2 and all changes in it will be deleted. Version 1 remains the latest published version.')).toBeTruthy()
    await user.click(within(dialog()).getByRole('button', { name: 'Cancel' }))
    expect(lib.data!.packageVersions.some((v) => v.id === id('01b'))).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Discard draft' }))
    await user.click(within(dialog()).getByRole('button', { name: 'Discard draft' }))
    await waitFor(() => expect(lib.data!.packageVersions.some((v) => v.id === id('01b'))).toBe(false))
    expect(screen.getByText('This package version is published and can never be changed.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Discard draft' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Create revision' })).toBeTruthy()
  })

  it('does not offer discard for a first draft', async () => {
    setAuthor({ name: 'Kari' })
    const data = libraryFrom('valid/backup-large.json')
    data.packageVersions = data.packageVersions.filter((v) => v.id !== id('01a'))
    data.packageVersions[0].versionNumber = 1
    setup('en', data)
    await goTo(`#/package/${id('018')}`)
    expect(await screen.findByRole('button', { name: 'Publish package version' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Discard draft' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Compare versions' })).toBeNull()
  })

  it('compares versions with both revision comments', async () => {
    setAuthor({ name: 'Kari' })
    setup()
    const user = userEvent.setup()
    await goTo(`#/package/${id('018')}`)
    await user.click(await screen.findByRole('button', { name: 'Compare versions' }))
    const panel = screen.getByRole('region', { name: 'Compare versions' })
    expect((within(panel).getByLabelText('From version') as HTMLSelectElement).value).toBe(id('01a'))
    expect((within(panel).getByLabelText('To version') as HTMLSelectElement).value).toBe(id('01b'))
    expect(within(panel).getByText('Issued for tender')).toBeTruthy()
    expect(within(panel).getByText('Work in progress')).toBeTruthy()
    const added = within(panel).getByRole('region', { name: 'Added (1)' })
    expect(within(added).getByText('DEMO-AC-0001')).toBeTruthy()
    expect(within(within(panel).getByRole('region', { name: 'Removed (1)' })).getByText('DEMO-OTS-0002')).toBeTruthy()
    const updated = within(panel).getByRole('region', { name: 'Updated (2)' })
    expect(within(updated).getByText('v1 → v3')).toBeTruthy()
    expect(within(updated).getByText('v1 → v2')).toBeTruthy()
    await user.selectOptions(within(panel).getByLabelText('From version'), id('01b'))
    expect(within(panel).getByText('Choose two different versions.')).toBeTruthy()
    await user.click(within(panel).getByRole('button', { name: 'Close comparison' }))
    expect(screen.queryByRole('region', { name: 'Compare versions' })).toBeNull()
  })

  it('shows where a published version is in use', async () => {
    setAuthor({ name: 'Kari' })
    setup('en', withProject(libraryFrom('valid/backup-large.json')))
    const user = userEvent.setup()
    await goTo(`#/package/${id('018')}`)
    await user.selectOptions(await screen.findByLabelText('Package version'), id('01a'))
    // One button instead of a badge per project; the list is in a dialog.
    await user.click(screen.getByRole('button', { name: 'Used in projects (1)' }))
    const list = within(screen.getByTestId('package-usage-list'))
    expect(list.getByRole('link', { name: 'P-2027' }).getAttribute('href')).toBe('#/project/P-2027')
    expect(list.getByText('Baseline 1')).toBeTruthy()
    expect(screen.getByText('This version is used by a project baseline and can never be deleted.')).toBeTruthy()
    await user.keyboard('{Escape}')
    await user.selectOptions(screen.getByLabelText('Package version'), id('01b'))
    expect(screen.queryByRole('button', { name: /Used in projects/ })).toBeNull()
  })

  it('uses Norwegian texts for versioning', async () => {
    setAuthor({ name: 'Kari' })
    setup('nb-NO', withProject(libraryFrom('valid/backup-large.json')))
    const user = userEvent.setup()
    await goTo(`#/package/${id('018')}`)
    expect(await screen.findByRole('button', { name: 'Forkast utkast' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Sammenlign versjoner' })).toBeTruthy()
    await user.selectOptions(screen.getByLabelText('Pakkeversjon'), id('01a'))
    expect(screen.getByRole('button', { name: 'Brukes i prosjekter (1)' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Opprett revisjon' })).toBeNull() // a draft exists
  })
})

describe('LibraryProvider.apply()', () => {
  it('rejects a change to a published package version and writes nothing', async () => {
    const repo = setup()
    await waitFor(() => expect(lib.data).toBeDefined())
    const published = lib.data!.packageVersions.find((v) => v.status === 'published')!
    const before = await repo.load()
    let result: Awaited<ReturnType<LibraryValue['apply']>> | undefined
    await act(async () => {
      result = await lib.apply({ upsert: { packageVersions: [{ ...published, items: [] }] } })
    })
    expect(result).toMatchObject({ ok: false, issues: [expect.objectContaining({ code: 'domain.historyChanged' })] })
    expect(await repo.load()).toEqual(before)
  })
})
