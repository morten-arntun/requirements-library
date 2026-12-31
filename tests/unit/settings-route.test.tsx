// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../src/App'
import { parseHash, routeHref } from '../../src/ui/routing'
import { MemoryRepository } from '../../src/storage/memoryRepository'

beforeEach(() => {
  localStorage.clear()
  window.location.hash = '#/library'
})
afterEach(cleanup)

describe('settings tab in the address', () => {
  it('parses and builds #/settings?tab=help', () => {
    expect(parseHash('#/settings?tab=help')).toEqual({ view: 'settings', tab: 'help' })
    expect(parseHash('#/settings')).toEqual({ view: 'settings' })
    expect(routeHref({ view: 'settings', tab: 'help' })).toBe('#/settings?tab=help')
    expect(routeHref({ view: 'settings' })).toBe('#/settings')
  })
  it('the «Kom i gang» card links to Help, which opens the Help tab', async () => {
    const user = userEvent.setup()
    render(<App repository={new MemoryRepository({})} initialLanguage="en" />)
    const link = await screen.findByRole('link', { name: 'See Help' })
    expect(link.getAttribute('href')).toBe('#/settings?tab=help')
    await user.click(link)
    expect((await screen.findByRole('tab', { name: 'Help' })).getAttribute('aria-selected')).toBe('true')
  })
})
