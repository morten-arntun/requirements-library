// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { ValidationIssue } from '../../../src/core/validation/schemaValidator'
import { I18nProvider } from '../../../src/ui/i18n/I18nProvider'
import { IssueList } from '../../../src/ui/import-export/IssueList'

afterEach(cleanup)

const w = (i: number): ValidationIssue => ({ path: `/requirementVersions/${i}/title`, code: 'import.duplicateTitle', params: { name: `«A${i}»`, title: 'T', others: '«B»' }, severity: 'warning' })

describe('IssueList grouping', () => {
  it('collapses repeated duplicate warnings into one group and names each requirement', () => {
    render(<I18nProvider initialLanguage="en"><IssueList title="Warnings" tone="warning" issues={[w(1), w(2), w(3)]} /></I18nProvider>)
    const groups = screen.getAllByTestId('issue-group')
    expect(groups).toHaveLength(1)
    expect(within(groups[0]).getByText(/\(3\)/)).toBeTruthy()
    expect(groups[0].textContent).toContain('«A2»')
  })
  it('shows a single warning without a group', () => {
    render(<I18nProvider initialLanguage="en"><IssueList title="Warnings" tone="warning" issues={[w(1)]} /></I18nProvider>)
    expect(screen.queryAllByTestId('issue-group')).toHaveLength(0)
  })
})
