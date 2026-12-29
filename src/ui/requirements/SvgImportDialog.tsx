import { useId, useState, type ChangeEvent } from 'react'
import { decodeSvgInput, reviewSvg, SVG_INPUT_MAX_BYTES, type RemovalCategory, type SvgReview } from '../../core/svg'
import type { MessageKey } from '../../i18n'
import { Badge, Button, Dialog } from '../components'
import { useI18n } from '../i18n/I18nContext'

type Approved = Extract<SvgReview, { status: 'clean' | 'modified' }>

/**
 * Paste or choose one SVG, review it locally and approve the safe result.
 * Only the validated output is ever previewed (as an image), never the original markup.
 * Cancel, rejection or closing makes no change; the caller replaces nothing until onAccept.
 */
export function SvgImportDialog({ open, replacing, onCancel, onAccept }: {
  open: boolean
  replacing: boolean
  onCancel: () => void
  onAccept: (result: { svg: string; sanitizationVersion: string }) => void
}) {
  const { t } = useI18n()
  const fileId = useId()
  const [pasted, setPasted] = useState('')
  const [review, setReview] = useState<SvgReview>()
  const [verified, setVerified] = useState(false)

  const reset = () => {
    setPasted('')
    setReview(undefined)
    setVerified(false)
  }
  const close = () => {
    reset()
    onCancel()
  }
  const run = (input: string | undefined) => {
    setVerified(false)
    setReview(reviewSvg(input))
  }
  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > SVG_INPUT_MAX_BYTES) return run(undefined)
    run(decodeSvgInput(await file.arrayBuffer()))
  }
  const approved: Approved | undefined = review && review.status !== 'rejected' ? review : undefined
  const canAccept = !!approved && (approved.status === 'clean' || verified)

  return (
    <Dialog
      open={open}
      onClose={close}
      title={t(replacing ? 'svg.import.replaceTitle' : 'svg.import.title')}
      footer={
        <>
          <Button onClick={close}>{t('action.cancel')}</Button>
          <Button
            variant="primary"
            disabled={!canAccept}
            onClick={() => {
              if (!approved) return
              onAccept({ svg: approved.svg, sanitizationVersion: approved.sanitizationVersion })
              reset()
            }}
          >
            {t(replacing ? 'svg.import.replace' : 'svg.import.insert')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-sm">
        <p className="text-neutral-700">{t('svg.import.help')}</p>
        <label className="flex flex-col gap-1">
          <span className="font-medium">{t('svg.import.paste')}</span>
          <textarea
            className="min-h-24 rounded border border-neutral-300 p-2 font-mono text-xs"
            value={pasted}
            spellCheck={false}
            onChange={(e) => setPasted(e.target.value)}
            onPaste={(e) => {
              // Only the user's own paste is read; prefer the SVG flavour if the source offers one.
              const svg = e.clipboardData.getData('image/svg+xml')
              if (svg) {
                e.preventDefault()
                setPasted(svg)
                run(svg)
              }
            }}
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <Button disabled={!pasted.trim()} onClick={() => run(pasted)}>
            {t('svg.import.check')}
          </Button>
          <input id={fileId} type="file" accept=".svg,image/svg+xml" className="peer sr-only" onChange={onFile} data-testid="svg-file-input" />
          <label htmlFor={fileId} className="inline-flex h-9 cursor-pointer items-center rounded border border-neutral-300 bg-white px-3.5 font-medium hover:bg-neutral-50 peer-focus-visible:outline-2 peer-focus-visible:outline-accent-700">
            {t('svg.import.chooseFile')}
          </label>
        </div>

        {review && (
          <section aria-live="polite" data-testid="svg-review" data-status={review.status} className="flex flex-col gap-2 rounded border border-neutral-200 p-3">
            <p className="flex items-center gap-2 font-semibold">
              {t('svg.import.result')}
              <Badge tone={review.status === 'clean' ? 'success' : review.status === 'modified' ? 'warning' : 'danger'}>
                {t(`svg.status.${review.status}`)}
              </Badge>
            </p>
            {review.status === 'rejected' ? (
              <>
                <ul className="list-disc pl-5">
                  {review.failures.map((f, i) => (
                    <li key={i}>{t(f.code as MessageKey, f.params)}</li>
                  ))}
                </ul>
                <p className="text-neutral-700">{t('svg.import.rejectedHelp')}</p>
              </>
            ) : (
              <>
                {review.status === 'modified' && (
                  <>
                    <p>{t('svg.import.modifiedHelp')}</p>
                    <ul className="list-disc pl-5">
                      {(Object.entries(review.removals) as [RemovalCategory, number][]).map(([category, n]) => (
                        <li key={category}>{t(`svg.removal.${category}`, { n })}</li>
                      ))}
                    </ul>
                  </>
                )}
                <img
                  src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(review.svg)}
                  alt={t('svg.import.previewAlt')}
                  className="max-h-80 max-w-full self-start border border-neutral-200 bg-white"
                />
                {review.status === 'modified' && (
                  <label className="inline-flex items-start gap-2 font-medium">
                    <input type="checkbox" className="mt-0.5 size-4" checked={verified} onChange={(e) => setVerified(e.target.checked)} />
                    {t('svg.import.verify')}
                  </label>
                )}
              </>
            )}
          </section>
        )}
      </div>
    </Dialog>
  )
}
