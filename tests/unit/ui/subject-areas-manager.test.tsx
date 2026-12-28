// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../../src/App'
import type { LibraryData } from '../../../src/core/models'
import { MemoryRepository } from '../../../src/storage/memoryRepository'
import { setAuthor } from '../../../src/ui/settings/author'

const t = '2026-12-28T10:00:00Z'
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

function seed(areas: number): LibraryData {
  const categories: LibraryData['categories'] = []
  for (let i = 1; i <= areas; i++) {
    categories.push({ id: id(i), name: `Area ${i}`, subjectPrefix: String(300 + i), nextSequenceNumber: 1, lastChange: t })
  }
  categories.push({ id: id(900), name: 'Air handling units', parentId: id(1), lastChange: t })
  return {
    library: { id: id(999), name: 'Lib', prefix: 'NFK', createdAt: t, lastChange: t },
    categories,
    requirements: [], requirementVersions: [], packages: [], packageVersions: [], relations: [], projects: [], projectBaselines: [],
  }
}

beforeEach(async () => {
  localStorage.clear()
  setAuthor({ name: 'Kari', title: 'BMS engineer' })
  window.location.hash = '#/settings'
})
afterEach(cleanup)

describe('subject areas manager', () => {
  it('lists many areas compactly, searches by name, prefix and category, and edits the selected one', async () => {
    const repo = new MemoryRepository({ initialData: seed(40) })
    const user = userEvent.setup()
    render(<App repository={repo} initialLanguage="en" />)
    await act(async () => window.dispatchEvent(new HashChangeEvent('hashchange')))
    await screen.findByText('Subject areas (40)')
    const list = screen.getByRole('list', { name: 'Subject areas' })
    expect(within(list).getAllByRole('button')).toHaveLength(40)
    // Only one area is expanded for editing at a time
    expect(screen.getAllByLabelText('Subject prefix')).toHaveLength(1)

    await user.type(screen.getByLabelText('Search subject areas and categories'), '315')
    expect(within(list).getAllByRole('button')).toHaveLength(1)
    await user.clear(screen.getByLabelText('Search subject areas and categories'))
    await user.type(screen.getByLabelText('Search subject areas and categories'), 'air handling')
    expect(within(screen.getByRole('list', { name: 'Subject areas' })).getAllByRole('button').map((b) => b.textContent)).toEqual([
      expect.stringContaining('Area 1'),
    ])
    expect(within(screen.getByRole('list', { name: 'Subject areas' })).getByRole('button', { name: '301 – Area 1' })).toBeTruthy()
    await user.clear(screen.getByLabelText('Search subject areas and categories'))

    await user.click(within(screen.getByRole('list', { name: 'Subject areas' })).getByRole('button', { name: '307 – Area 7' }))
    expect(screen.getByDisplayValue('Area 7')).toBeTruthy()
  })

  it('adds nested subcategories from the tree', async () => {
    const repo = new MemoryRepository({ initialData: seed(2) })
    const user = userEvent.setup()
    render(<App repository={repo} initialLanguage="en" />)
    await act(async () => window.dispatchEvent(new HashChangeEvent('hashchange')))
    const tree = await screen.findByRole('tree', { name: 'Categories' })
    await user.click(within(tree).getByRole('button', { name: 'Actions for Air handling units' }))
    await user.click(within(tree).getByRole('button', { name: 'Add subcategory' }))
    await user.type(screen.getByLabelText('New subcategory under Air handling units'), 'Fans')
    const sub = screen.getByLabelText('New subcategory under Air handling units').closest('form')!
    await user.click(within(sub).getByRole('button', { name: 'Add category' }))
    await waitFor(async () => expect((await repo.load())!.categories.find((c) => c.name === 'Fans')?.parentId).toBe(id(900)))
    expect(await screen.findByRole('treeitem', { name: 'Fans' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Collapse Air handling units' }))
    expect(screen.queryByRole('treeitem', { name: 'Fans' })).toBeNull()
  })

  it('creates a subject area from the dialog and selects it', async () => {
    const repo = new MemoryRepository({ initialData: seed(1) })
    const user = userEvent.setup()
    render(<App repository={repo} initialLanguage="en" />)
    await act(async () => window.dispatchEvent(new HashChangeEvent('hashchange')))
    await user.click(await screen.findByRole('button', { name: 'New subject area' }))
    const d = screen.getByRole('dialog')
    await user.type(within(d).getByLabelText('Name'), 'Ventilation')
    await user.type(within(d).getByLabelText(/^Subject prefix/), '360')
    await user.click(within(d).getByRole('button', { name: 'Add subject area' }))
    expect(await screen.findByDisplayValue('Ventilation')).toBeTruthy()
    expect(screen.getByText('Subject areas (2)')).toBeTruthy()
  })
})
