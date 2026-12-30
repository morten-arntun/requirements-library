// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../../src/App'
import { MemoryRepository } from '../../../src/storage/memoryRepository'

beforeEach(() => { localStorage.clear(); window.location.hash = '#/library' })
afterEach(cleanup)

describe('demo library (dev and preview only)', () => {
  it('loads from the first-run screen and sets the demo author', async () => {
    const repo = new MemoryRepository({})
    const user = userEvent.setup()
    render(<App repository={repo} initialLanguage="en" />)
    await user.click(await screen.findByRole('button', { name: 'Load demo library' }))
    await waitFor(async () => expect((await repo.load())?.library.prefix).toBe('DEMO'))
    expect((await repo.load())?.requirements.length).toBe(28)
    expect(JSON.parse(localStorage.getItem('reqlib.author')!).name).toBe('Demo Testesen')
  })
  it('offers a reset in Settings that clears this namespace only', async () => {
    const repo = new MemoryRepository({})
    const user = userEvent.setup()
    localStorage.setItem('reqlib-preview-99.author', 'other')
    render(<App repository={repo} initialLanguage="en" />)
    await user.click(await screen.findByRole('button', { name: 'Load demo library' }))
    window.location.hash = '#/settings'
    await user.click(await screen.findByRole('tab', { name: /library/i }))
    expect(await screen.findByTestId('preview-reset')).toBeTruthy()
    expect(localStorage.getItem('reqlib-preview-99.author')).toBe('other')
  })
})
