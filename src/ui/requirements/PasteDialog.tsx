import { useState, type ClipboardEvent } from 'react'
import type { TableBlock } from '../../core/models'
import { isBlankTable, parseClipboard, planPaste, type ParseResult } from '../../modules/requirements/paste'
import { Button, Dialog } from '../components'
import { useI18n } from '../i18n/I18nContext'

export type PasteSource = { html?: string; text?: string }

export function readClipboard(e: ClipboardEvent): PasteSource {
  return { html: e.clipboardData.getData('text/html') || undefined, text: e.clipboardData.getData('text/plain') }
}

/**
 * Preview and apply one pasted range. Nothing changes until “Insert”; cancelling
 * or a parse failure leaves the draft untouched.
 */
export function PasteDialog({ table, at, initial, onApply, onClose }: {
  table: TableBlock
  at: { row: number; column: number }
  initial?: PasteSource
  onApply: (next: TableBlock) => void
  onClose: () => void
}) {
  const { t } = useI18n()
  const [parsed, setParsed] = useState<ParseResult | undefined>(() => (initial ? parseClipboard(initial) : undefined))
  const [headings, setHeadings] = useState(false)
  const [ackMerged, setAckMerged] = useState(false)
  const [ackOverwrite, setAckOverwrite] = useState(false)
  const fresh = isBlankTable(table)
  const plan = parsed?.ok ? planPaste(table, parsed.rows, at, fresh && headings) : undefined
  const blocked = !plan || (parsed?.ok && parsed.merged && !ackMerged) || (plan.overwrites.length > 0 && !ackOverwrite)

  const onPaste = (e: ClipboardEvent) => {
    e.preventDefault()
    setAckMerged(false)
    setAckOverwrite(false)
    setParsed(parseClipboard(readClipboard(e)))
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('paste.title')}
      footer={
        <>
          <Button onClick={onClose}>{t('action.cancel')}</Button>
          <Button variant="primary" disabled={blocked} onClick={() => plan && onApply(plan.table)}>
            {t('paste.insert')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-sm" data-testid="paste-dialog">
        <textarea
          autoFocus
          readOnly
          rows={2}
          aria-label={t('paste.target')}
          placeholder={t('paste.target')}
          className="w-full rounded border border-dashed border-neutral-400 p-2"
          onPaste={onPaste}
          data-testid="paste-target"
        />
        {parsed && !parsed.ok && (
          <p role="alert" className="font-medium text-red-700">{t(parsed.code)}</p>
        )}
        {parsed?.ok && plan && (
          <>
            <p role="status" data-testid="paste-summary">
              {t('paste.summary', {
                rows: parsed.rows.length,
                columns: parsed.rows[0].length,
                destination: fresh ? t('paste.destinationNew') : t('paste.destinationCell', { row: at.row + 1, column: at.column + 1 }),
              })}
              {(plan.addedRows > 0 || plan.addedColumns > 0) && ' ' + t('paste.expands', { rows: plan.addedRows, columns: plan.addedColumns })}
            </p>
            {fresh && (
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" className="size-4" checked={headings} onChange={(e) => setHeadings(e.target.checked)} />
                {t('paste.firstRowHeadings')}
              </label>
            )}
            {parsed.merged && (
              <label className="inline-flex items-start gap-2 font-medium text-amber-900">
                <input type="checkbox" className="mt-0.5 size-4" checked={ackMerged} onChange={(e) => setAckMerged(e.target.checked)} />
                {t('paste.merged')}
              </label>
            )}
            {plan.overwrites.length > 0 && (
              <label className="inline-flex items-start gap-2 font-medium text-amber-900">
                <input type="checkbox" className="mt-0.5 size-4" checked={ackOverwrite} onChange={(e) => setAckOverwrite(e.target.checked)} data-testid="paste-ack-overwrite" />
                {t('paste.overwrite', { n: plan.overwrites.length })}
              </label>
            )}
            <div className="max-h-72 overflow-auto rounded border border-neutral-200">
              <table className="w-full border-collapse text-xs" data-testid="paste-preview">
                {plan.table.headings && (
                  <thead>
                    <tr>{plan.table.headings.map((h, c) => <th key={c} className="border border-neutral-300 bg-accent-50 p-1 text-left whitespace-pre-wrap">{h}</th>)}</tr>
                  </thead>
                )}
                <tbody>
                  {plan.table.rows.map((row, r) => (
                    <tr key={r}>
                      {row.map((v, c) => {
                        const over = plan.overwrites.some(o => o.row === r && o.column === c)
                        return <td key={c} data-overwrite={over || undefined} className={over ? 'border border-amber-500 bg-amber-50 p-1 whitespace-pre-wrap' : 'border border-neutral-300 p-1 whitespace-pre-wrap'}>{v}</td>
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </Dialog>
  )
}
