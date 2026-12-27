// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConfirmDialog, EmptyState, ObligationBadge, Select, StatusBadge, TextField } from '../../../src/ui/components'
import { I18nProvider } from '../../../src/ui/i18n/I18nProvider'

afterEach(cleanup)

const wrap = (ui: ReactNode, lang: 'en' | 'nb-NO' = 'en') => render(<I18nProvider initialLanguage={lang}>{ui}</I18nProvider>)

describe('ConfirmDialog', () => {
  function Harness({ onConfirm }: { onConfirm: () => void }) {
    const [open, setOpen] = useState(false)
    return (
      <>
        <button onClick={() => setOpen(true)}>open</button>
        <ConfirmDialog
          open={open}
          title="Update all references?"
          onCancel={() => setOpen(false)}
          onConfirm={() => {
            onConfirm()
            setOpen(false)
          }}
        >
          3 references will change.
        </ConfirmDialog>
      </>
    )
  }

  it('opens, confirms and closes without window.confirm', async () => {
    const user = userEvent.setup()
    const confirmSpy = vi.spyOn(window, 'confirm')
    const onConfirm = vi.fn()
    wrap(<Harness onConfirm={onConfirm} />)
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(screen.getByText('open'))
    const dialog = screen.getByRole('dialog', { name: 'Update all references?' })
    expect(dialog.textContent).toContain('3 references will change.')
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(onConfirm).toHaveBeenCalledOnce()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(confirmSpy).not.toHaveBeenCalled()
  })

  it('cancel and the close button do not confirm', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    wrap(<Harness onConfirm={onConfirm} />, 'nb-NO')
    await user.click(screen.getByText('open'))
    await user.click(screen.getByRole('button', { name: 'Avbryt' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(screen.getByText('open'))
    await user.click(screen.getByRole('button', { name: 'Lukk' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onConfirm).not.toHaveBeenCalled()
  })
})

describe('form fields', () => {
  it('TextField links label, hint and error', () => {
    wrap(<TextField label="Prefix" hint="2–10 letters" error="Required" defaultValue="" />)
    const input = screen.getByLabelText('Prefix')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    const describedBy = input.getAttribute('aria-describedby')!.split(' ')
    expect(describedBy.map((id) => document.getElementById(id)?.textContent)).toEqual(['2–10 letters', 'Required'])
  })

  it('Select renders options with an accessible label', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    wrap(<Select label="Obligation" options={[{ value: 'shall', label: 'Shall' }, { value: 'should', label: 'Should' }]} onChange={(e) => onChange(e.target.value)} />)
    await user.selectOptions(screen.getByLabelText('Obligation'), 'should')
    expect(onChange).toHaveBeenCalledWith('should')
  })
})

describe('badges and empty state', () => {
  it('translates status and obligation values', () => {
    wrap(
      <>
        <StatusBadge status="withdrawn" />
        <ObligationBadge obligation="should" />
      </>,
      'nb-NO',
    )
    expect(screen.getByText('Tilbaketrukket')).toBeTruthy()
    expect(screen.getByText('Bør')).toBeTruthy()
  })

  it('EmptyState shows title, text and action', () => {
    wrap(<EmptyState title="Nothing" description="Add something" action={<button>Add</button>} />)
    expect(screen.getByText('Nothing')).toBeTruthy()
    expect(screen.getByText('Add something')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add' })).toBeTruthy()
  })
})
