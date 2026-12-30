// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { allShown, getDisplay, setDisplay, SHOW_ALL } from '../../src/ui/settings/display'

describe('display setting', () => {
  beforeEach(() => localStorage.clear())
  it('shows everything by default and after malformed storage', () => {
    expect(getDisplay()).toEqual(SHOW_ALL)
    localStorage.setItem('reqlib.display', '{not json')
    expect(getDisplay()).toEqual(SHOW_ALL)
  })
  it('stores each choice; only explicit false hides', () => {
    setDisplay({ text: false, tables: true, figures: false })
    expect(getDisplay()).toEqual({ text: false, tables: true, figures: false })
    expect(allShown(getDisplay())).toBe(false)
    localStorage.setItem('reqlib.display', JSON.stringify({ text: 0, tables: null }))
    expect(getDisplay()).toEqual(SHOW_ALL)
  })
})
