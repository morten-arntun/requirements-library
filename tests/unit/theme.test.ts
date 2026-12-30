// @vitest-environment jsdom
import { describe, expect, it, beforeEach } from 'vitest'
import { getThemePreference, resolveTheme, setThemePreference, THEME_KEY } from '../../src/ui/settings/theme'

describe('theme preference', () => {
  beforeEach(() => localStorage.clear())
  it('defaults to system and resolves explicit choices', () => {
    expect(getThemePreference()).toBe('system')
    expect(resolveTheme('dark')).toBe('dark')
    expect(resolveTheme('light')).toBe('light')
  })
  it('stores overrides and clears for system', () => {
    setThemePreference('dark')
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    setThemePreference('system')
    expect(localStorage.getItem(THEME_KEY)).toBeNull()
  })
})
