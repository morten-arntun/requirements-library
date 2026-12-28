// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../../src/App'
import type { LibraryData } from '../../../src/core/models'
import { MemoryRepository } from '../../../src/storage/memoryRepository'
import { setAuthor } from '../../../src/ui/settings/author'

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

const dialog = () => screen.getByRole('dialog')
const h1 = () => screen.getByRole('heading', { level: 1 })

async function addSubjectArea(user: ReturnType<typeof userEvent.setup>, name: string, prefix: string) {
  await user.click(screen.getByRole('button', { name: 'New subject area' }))
  const d = screen.getByRole('dialog')
  await user.type(within(d).getByLabelText('Name'), name)
  await user.type(within(d).getByLabelText(/^Subject prefix/), prefix)
  await user.click(within(d).getByRole('button', { name: 'Add subject area' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}

async function createLibraryAndArea(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('heading', { level: 1, name: 'Create your library' })
  await user.type(screen.getByLabelText('Library name'), 'OT library')
  await user.type(screen.getByLabelText(/^Library prefix/), 'nfk')
  await user.type(screen.getByLabelText('Name'), 'Kari Nordmann')
  await user.type(screen.getByLabelText('Title or role'), 'BMS engineer')
  await user.click(screen.getByRole('button', { name: 'Create library' }))
  await screen.findByRole('heading', { level: 1, name: 'Library' })
  expect(screen.getByText('OT library (NFK)')).toBeTruthy()

  await goTo('#/settings')
  await addSubjectArea(user, 'Building automation', 'sd')
  await screen.findByDisplayValue('Building automation')
  await goTo('#/library')
}

async function newRequirement(user: ReturnType<typeof userEvent.setup>, title: string, text: string) {
  await user.click(screen.getByRole('button', { name: 'New requirement' }))
  await user.type(within(dialog()).getByLabelText('Title'), title)
  await user.type(within(dialog()).getByLabelText('Requirement text'), text)
  await user.click(within(dialog()).getByRole('button', { name: 'Create draft' }))
  await waitFor(() => expect(window.location.hash).toMatch(/^#\/requirement\//))
  await act(async () => window.dispatchEvent(new HashChangeEvent('hashchange')))
  await screen.findByRole('heading', { name: /Draft \(version 1\)/ })
}

async function publishWith(user: ReturnType<typeof userEvent.setup>, comment?: string) {
  await user.click(within(screen.getByRole('toolbar')).getByRole('button', { name: 'Publish revision' }))
  const box = within(dialog()).getByLabelText('Revision comment')
  if (comment !== undefined) {
    await user.clear(box)
    if (comment) await user.type(box, comment)
  }
  await user.click(within(dialog()).getByRole('button', { name: 'Publish revision' }))
}

describe('requirements flow', () => {
  it('create library → requirement → publish → revision → publish → compare', async () => {
    const user = userEvent.setup()
    const repo = new MemoryRepository()
    render(<App repository={repo} initialLanguage="en" />)
    await createLibraryAndArea(user)

    await newRequirement(user, 'BACnet device instance numbers', 'Each device shall have a unique instance number.')
    expect(h1().textContent).toContain('Draft')

    // Empty comment is rejected in the dialog.
    await publishWith(user, '')
    expect(within(dialog()).getByRole('alert').textContent).toContain('A comment is required')
    await user.type(within(dialog()).getByLabelText('Revision comment'), 'First publication')
    await user.click(within(dialog()).getByRole('button', { name: 'Publish revision' }))
    await waitFor(() => expect(h1().textContent).toContain('NFK-SD-0001'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText('Published versions cannot be changed. Create a revision to make changes.')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Create revision' }))
    await screen.findByRole('heading', { name: 'Draft (version 2)' })
    const text = screen.getByLabelText('Requirement text')
    await user.clear(text)
    await user.type(text, 'Each device shall have a site-wide unique instance number.')
    // Unsaved edits make the browser warn before closing the tab.
    const unload = () => {
      const e = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(e)
      return e.defaultPrevented
    }
    expect(unload()).toBe(true)
    // Publishing would use the saved draft, so it waits for Save draft.
    expect((screen.getByRole('button', { name: 'Publish revision' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Save the draft before publishing.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Save draft' }))
    await screen.findByText('Draft saved in this browser')
    expect(unload()).toBe(false)

    await publishWith(user, 'Clarified scope')
    await waitFor(() => expect(screen.queryByRole('heading', { name: /Draft \(version/ })).toBeNull())
    expect(h1().textContent).toContain('NFK-SD-0001')

    await user.click(screen.getByRole('button', { name: 'Compare versions' }))
    const compare = screen.getByRole('heading', { name: 'Compare versions', level: 2 }).closest('section')!
    const diff = within(compare).getByLabelText('Requirement text')
    expect(diff.querySelector('ins')?.textContent).toContain('site-wide')
    expect(within(compare).getByText('First publication')).toBeTruthy()
    expect(within(compare).getByText('Clarified scope')).toBeTruthy()

    // History shows both versions with dates.
    const history = screen.getByRole('heading', { name: 'History' }).closest('section')!
    expect(within(history).getByText('Version 1')).toBeTruthy()
    expect(within(history).getByText('Version 2')).toBeTruthy()
    expect(within(history).getAllByText(/^\d{4}-\d{2}-\d{2}$/).length).toBeGreaterThanOrEqual(2)

    const stored = (await repo.load()) as LibraryData
    expect(stored.requirements[0].code).toBe('NFK-SD-0001')
    expect(stored.requirementVersions.map((v) => v.status)).toEqual(['published', 'published'])
    expect(stored.categories[0].nextSequenceNumber).toBe(2)

    // The library list shows the code and status.
    await goTo('#/library')
    const list = await screen.findByRole('list', { name: 'Requirements' })
    expect(within(list).getByText('NFK-SD-0001')).toBeTruthy()
    expect(within(list).getByText('Published')).toBeTruthy()
  })

  it('withdraws and reactivates with mandatory comments', async () => {
    const user = userEvent.setup()
    render(<App repository={new MemoryRepository()} initialLanguage="en" />)
    await createLibraryAndArea(user)
    await newRequirement(user, 'Time sync', 'All controllers shall use NTP.')
    await publishWith(user)
    await waitFor(() => expect(h1().textContent).toContain('NFK-SD-0001'))

    await user.click(screen.getByRole('button', { name: 'Withdraw' }))
    await user.click(within(dialog()).getByRole('button', { name: 'Withdraw' }))
    expect(within(dialog()).getByRole('alert').textContent).toContain('A comment is required')
    await user.type(within(dialog()).getByLabelText('Comment'), 'Covered by the network standard')
    await user.click(within(dialog()).getByRole('button', { name: 'Withdraw' }))
    await screen.findByText(/This requirement is withdrawn/)
    expect(screen.queryByRole('button', { name: 'Create revision' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Reactivate' }))
    await user.type(within(dialog()).getByLabelText('Comment'), 'Still needed')
    await user.click(within(dialog()).getByRole('button', { name: 'Reactivate' }))
    await waitFor(() => expect(screen.queryByText(/This requirement is withdrawn/)).toBeNull())
    const history = screen.getByRole('heading', { name: 'History' }).closest('section')!
    expect(within(history).getByText('Covered by the network standard')).toBeTruthy()
    expect(within(history).getByText('Still needed')).toBeTruthy()
    expect(within(history).getByText('Reactivated')).toBeTruthy()
  })

  it('deletes an unpublished requirement and never reuses its number', async () => {
    const user = userEvent.setup()
    const repo = new MemoryRepository()
    render(<App repository={repo} initialLanguage="en" />)
    await createLibraryAndArea(user)
    await newRequirement(user, 'First', 'Text one.')
    await publishWith(user)
    await waitFor(() => expect(h1().textContent).toContain('NFK-SD-0001'))
    await goTo('#/library')
    await newRequirement(user, 'Second', 'Text two.')
    await user.click(screen.getByRole('button', { name: 'Delete unpublished requirement' }))
    await user.click(within(dialog()).getByRole('button', { name: 'Delete unpublished requirement' }))
    await waitFor(() => expect(window.location.hash).toBe('#/library'))
    await act(async () => window.dispatchEvent(new HashChangeEvent('hashchange')))
    await newRequirement(user, 'Third', 'Text three.')
    await publishWith(user)
    await waitFor(() => expect(h1().textContent).toContain('NFK-SD-0002'))
    const stored = (await repo.load()) as LibraryData
    expect(stored.requirements.map((r) => r.code).sort()).toEqual(['NFK-SD-0001', 'NFK-SD-0002'])
  })

  it('asks for an author before creating a requirement', async () => {
    const user = userEvent.setup()
    render(<App repository={new MemoryRepository()} initialLanguage="en" />)
    await screen.findByRole('heading', { level: 1, name: 'Create your library' })
    await user.type(screen.getByLabelText('Library name'), 'Lib')
    await user.type(screen.getByLabelText(/^Library prefix/), 'AB')
    await user.click(screen.getByRole('button', { name: 'Create library' }))
    await screen.findByRole('heading', { level: 1, name: 'Library' })
    expect(screen.getByText(/Set your name or title in Settings/)).toBeTruthy()
    await goTo('#/settings')
    await addSubjectArea(user, 'Area', 'AR')
    await screen.findByDisplayValue('Area')
    await goTo('#/library')
    await user.click(screen.getByRole('button', { name: 'New requirement' }))
    expect(within(dialog()).getByRole('heading', { name: 'Author required' })).toBeTruthy()
    expect(within(dialog()).getByRole('link', { name: 'Go to Settings' }).getAttribute('href')).toBe('#/settings')
  })

  it('shows source references as text and only links http(s) URLs', async () => {
    setAuthor({ name: 'Kari' })
    const user = userEvent.setup()
    render(<App repository={new MemoryRepository()} initialLanguage="en" />)
    await createLibraryAndArea(user)
    await newRequirement(user, 'Ref', 'Text.')
    const src = screen.getByLabelText(/^Source reference/)
    await user.type(src, 'javascript:alert(1)')
    await user.click(screen.getByRole('button', { name: 'Save draft' }))
    await publishWith(user)
    await waitFor(() => expect(h1().textContent).toContain('NFK-SD-0001'))
    expect(screen.getByText('javascript:alert(1)').tagName).toBe('SPAN')

    await user.click(screen.getByRole('button', { name: 'Create revision' }))
    const src2 = await screen.findByLabelText(/^Source reference/)
    await user.clear(src2)
    await user.type(src2, 'https://example.org/spec')
    await user.click(screen.getByRole('button', { name: 'Save draft' }))
    await publishWith(user, 'Link')
    const link = await screen.findByRole('link', { name: 'https://example.org/spec' })
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  })

  it('confirms a library prefix change and keeps existing codes', async () => {
    const user = userEvent.setup()
    const repo = new MemoryRepository()
    render(<App repository={repo} initialLanguage="en" />)
    await createLibraryAndArea(user)
    await newRequirement(user, 'A', 'Text.')
    await publishWith(user)
    await waitFor(() => expect(h1().textContent).toContain('NFK-SD-0001'))
    await goTo('#/settings')
    await user.click(screen.getByRole('tab', { name: 'Library' }))
    const prefix = screen.getByLabelText(/^Library prefix/)
    await user.clear(prefix)
    await user.type(prefix, 'OTL')
    await user.click(screen.getAllByRole('button', { name: 'Save' })[0])
    expect(within(dialog()).getByText(/Existing codes never change/)).toBeTruthy()
    await user.click(within(dialog()).getByRole('button', { name: 'Change prefix' }))
    await waitFor(async () => expect(((await repo.load()) as LibraryData).library.prefix).toBe('OTL'))
    expect(((await repo.load()) as LibraryData).requirements[0].code).toBe('NFK-SD-0001')
  })

  it('works in Norwegian', async () => {
    setAuthor({ name: 'Kari' })
    const user = userEvent.setup()
    render(<App repository={new MemoryRepository()} />)
    await screen.findByRole('heading', { level: 1, name: 'Opprett kravbiblioteket' })
    await user.type(screen.getByLabelText('Navn på biblioteket'), 'Bibliotek')
    await user.type(screen.getByLabelText(/^Bibliotekprefiks/), 'NFK')
    await user.click(screen.getByRole('button', { name: 'Opprett bibliotek' }))
    await screen.findByRole('heading', { level: 1, name: 'Bibliotek' })
    expect(screen.getByRole('button', { name: 'Nytt krav' })).toBeTruthy()
  })

  it('sets categories (incl. nested subcategories) when creating a requirement', async () => {
    setAuthor({ name: 'Kari', title: 'BMS engineer' })
    const t = '2026-12-27T18:00:00Z'
    const SD = '0b9e7c2a-6f4d-4f43-9d5e-2a1c3b4d5e6f'
    const BAC = '1c2d3e4f-5a6b-4c7d-8e9f-a0b1c2d3e4f5'
    const TREND = '2d3e4f5a-6b7c-4d8e-9f0a-b1c2d3e4f5a6'
    const seed: LibraryData = {
      library: { id: '550e8400-e29b-41d4-a716-446655440000', name: 'OT library', prefix: 'NFK', createdAt: t, lastChange: t },
      categories: [
        { id: SD, name: 'Building automation', subjectPrefix: 'SD', nextSequenceNumber: 1, lastChange: t },
        { id: BAC, name: 'BACnet', parentId: SD, lastChange: t },
        { id: TREND, name: 'Trends', parentId: BAC, lastChange: t },
      ],
      requirements: [], requirementVersions: [], packages: [], packageVersions: [], relations: [], projects: [], projectBaselines: [],
    }
    const repo = new MemoryRepository({ initialData: seed })
    const user = userEvent.setup()
    render(<App repository={repo} initialLanguage="en" />)
    await screen.findByRole('heading', { level: 1, name: 'Library' })
    await user.click(screen.getByRole('button', { name: 'New requirement' }))
    expect(within(dialog()).getByLabelText('Building automation / BACnet')).toBeTruthy()
    await user.click(within(dialog()).getByLabelText('Building automation / BACnet / Trends'))
    await user.type(within(dialog()).getByLabelText('Title'), 'Trend interval')
    await user.type(within(dialog()).getByLabelText('Requirement text'), 'Trends shall be logged every 15 minutes.')
    await user.click(within(dialog()).getByRole('button', { name: 'Create draft' }))
    await waitFor(async () => expect((await repo.load())!.requirements[0]?.categoryIds).toEqual([TREND]))
    await goTo('#/library')
    expect(await screen.findByText('Trends')).toBeTruthy()
  })

  it('creates only one subject area when "Add subject area" is clicked repeatedly', async () => {
    setAuthor({ name: 'Kari', title: 'BMS engineer' })
    const t = '2026-12-27T18:00:00Z'
    const repo = new MemoryRepository({
      initialData: {
        library: { id: '550e8400-e29b-41d4-a716-446655440000', name: 'OT library', prefix: 'NFK', createdAt: t, lastChange: t },
        categories: [], requirements: [], requirementVersions: [], packages: [], packageVersions: [], relations: [], projects: [], projectBaselines: [],
      },
    })
    const user = userEvent.setup()
    render(<App repository={repo} initialLanguage="en" />)
    await screen.findByRole('heading', { level: 1, name: 'Library' })
    await goTo('#/settings')
    await user.click(screen.getByRole('button', { name: 'New subject area' }))
    const form = screen.getByRole('dialog')
    await user.type(within(form).getByLabelText('Name'), 'Ventilation')
    await user.type(within(form).getByLabelText(/^Subject prefix/), 'VENT')
    const btn = within(form).getByRole('button', { name: 'Add subject area' })
    await act(async () => {
      btn.click(); btn.click(); btn.click(); btn.click()
    })
    await waitFor(async () => expect((await repo.load())!.categories.length).toBeGreaterThan(0))
    await new Promise((r) => setTimeout(r, 50))
    expect((await repo.load())!.categories.filter((c) => c.subjectPrefix === 'VENT')).toHaveLength(1)
  })
})
