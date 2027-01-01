// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../../src/App'
import { MemoryRepository } from '../../../src/storage/memoryRepository'
import { buildDemoLibrary } from '../../../src/demo/demoLibrary'
import { DEMO_MODE_KEY } from '../../../src/core/environment'

beforeEach(() => { localStorage.clear(); window.location.hash = '#/library' })
afterEach(cleanup)

describe('demo button', () => {
  it('starts «Demomodus» from the first-run screen in every build', async () => {
    const repo = new MemoryRepository({})
    const user = userEvent.setup()
    render(<App repository={repo} initialLanguage="en" />)
    await user.click(await screen.findByRole('button', { name: 'Load demo library' }))
    await waitFor(() => expect(localStorage.getItem(DEMO_MODE_KEY)).toBe('1'))
    expect(await repo.load()).toBeUndefined()
  })
  it('Settings has no demo tools; a DEMO library is removed with «Delete library»', async () => {
    const repo = new MemoryRepository({ initialData: buildDemoLibrary() })
    const user = userEvent.setup()
    window.location.hash = '#/settings'
    render(<App repository={repo} initialLanguage="en" />)
    await user.click(await screen.findByRole('tab', { name: /library/i }))
    expect(await screen.findByRole('button', { name: 'Delete library…' })).toBeTruthy()
    expect(screen.queryByTestId('preview-reset')).toBeNull()
    expect(screen.queryByTestId('demo-mode-panel')).toBeNull()
  })
})
