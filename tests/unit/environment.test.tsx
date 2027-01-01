// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { resolveEnvironment, storageKey, storageNamespace } from '../../src/core/environment'
import { I18nProvider } from '../../src/ui/i18n/I18nProvider'
import { PreviewBanner } from '../../src/ui/layout/AppShell'

const path = '/requirements-library/pr-preview/pr-14/'
afterEach(cleanup)

describe('environment', () => {
  it('keeps production keys unchanged', () => {
    const e = resolveEnvironment({}, '/requirements-library/')
    expect(storageNamespace(e)).toBe('reqlib')
    expect(storageKey('author', e)).toBe('reqlib.author')
    expect(storageKey('language', e)).toBe('reqlib.language')
  })
  it('scopes a preview to its PR number', () => {
    const e = resolveEnvironment({ pr: '14', commit: 'abcdef1234567890' }, path)
    expect(e).toEqual({ kind: 'preview', namespace: 'reqlib-preview-14', preview: { pr: 14, commit: 'abcdef1' } })
    expect(storageKey('author', e)).toBe('reqlib-preview-14.author')
  })
  it.each([
    [{ pr: '14' }, path],
    [{ commit: 'abcdef1' }, path],
    [{ pr: 'feat/x', commit: 'abcdef1' }, path],
    [{ pr: '14', commit: 'xyz' }, path],
    [{ pr: '14', commit: 'abcdef1' }, '/requirements-library/'],
    [{ pr: '14', commit: 'abcdef1' }, '/requirements-library/pr-preview/pr-15/'],
    [{ pr: '1', commit: 'abcdef1' }, '/requirements-library/pr-preview/pr-14/'],
  ])('stops instead of falling back to production: %j at %s', (env, p) => {
    const e = resolveEnvironment(env, p)
    expect(e.kind).toBe('invalid')
    expect(() => storageNamespace(e)).toThrow()
  })
})

describe('preview banner', () => {
  const preview = resolveEnvironment({ pr: '14', commit: 'abcdef1' }, path)
  it.each([['en', 'Preview of PR #14 (abcdef1). Use test data only.'], ['nb-NO', 'Forhåndsvisning av PR #14 (abcdef1). Bruk kun testdata.']] as const)('shows PR and commit in %s', (lang, text) => {
    render(<I18nProvider initialLanguage={lang}><PreviewBanner environment={preview} /></I18nProvider>)
    expect(screen.getByTestId('preview-banner').textContent).toBe(text)
  })
  it('shows the build title and «Endringsinfo» with description, changesets and changelog from preview-info.json', async () => {
    const info = { pr: 14, commit: 'abcdef1234', title: 'Koblet bibliotekfil', description: 'Synk via fil.', changesets: [{ level: 'minor', summary: 'Ny fil-synk.' }], commits: [{ hash: 'abcdef1', subject: 'Add sync' }], changelog: '# requirements-library\n\n## 0.3.0' }
    const orig = globalThis.fetch
    globalThis.fetch = (async () => new Response(JSON.stringify(info))) as typeof fetch
    try {
      render(<I18nProvider initialLanguage="nb-NO"><PreviewBanner environment={preview} /></I18nProvider>)
      expect(await screen.findByText('Koblet bibliotekfil')).toBeTruthy()
      screen.getByTestId('preview-info-open').click()
      const dialog = await screen.findByTestId('preview-info')
      expect(dialog.textContent).toContain('Synk via fil.')
      expect(dialog.textContent).toContain('Ny fil-synk.')
      expect(dialog.textContent).toContain('## 0.3.0')
    } finally {
      globalThis.fetch = orig
    }
  })
  it('is absent in production', () => {
    const { container } = render(<I18nProvider initialLanguage="en"><PreviewBanner environment={resolveEnvironment({}, '/')} /></I18nProvider>)
    expect(container.textContent).toBe('')
  })
})

describe('demo mode', () => {
  it('uses its own namespace with the demo flag, also in a preview', () => {
    const demo = resolveEnvironment({}, '/requirements-library/', true)
    expect(demo).toEqual({ kind: 'demo', namespace: 'reqlib-demo' })
    expect(storageKey('author', demo)).toBe('reqlib-demo.author')
    expect(resolveEnvironment({}, '/requirements-library/', false).kind).toBe('production')
    const preview = resolveEnvironment({ pr: '14', commit: 'abcdef1234567890' }, '/requirements-library/pr-preview/pr-14/', true)
    expect(preview).toEqual({ kind: 'demo', namespace: 'reqlib-preview-14-demo' })
    expect(resolveEnvironment({ pr: '14', commit: 'abcdef1234567890' }, '/requirements-library/pr-preview/pr-14/', false).kind).toBe('preview')
  })
})
