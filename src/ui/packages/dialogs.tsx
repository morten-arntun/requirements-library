import { useMemo, useState } from 'react'
import type { Author, LibraryData, PackageVersion } from '../../core/models'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import { addableRequirements, findOutdatedReferences, publishPackageVersion, type NodePath, addRequirementReference } from '../../modules/packages'
import { Button, Dialog, ObligationBadge, TextField } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { authorText, plural, usePackageCommand } from './helpers'
import { IssueList, TextArea } from './shared'

/** Dialog with one title field, used to add and rename sections. */
export function TitleDialog({
  open,
  heading,
  initial = '',
  submitLabel,
  hint,
  onSubmit,
  onClose,
}: {
  open: boolean
  heading: string
  initial?: string
  submitLabel: string
  hint?: string
  onSubmit: (title: string) => Promise<ValidationIssue[]>
  onClose: () => void
}) {
  const { t } = useI18n()
  const [title, setTitle] = useState(initial)
  const [issues, setIssues] = useState<ValidationIssue[]>([])
  const [lastInitial, setLastInitial] = useState(initial)
  if (initial !== lastInitial) {
    setLastInitial(initial)
    setTitle(initial)
  }
  const formId = 'pkg-title-form'
  const close = () => {
    setIssues([])
    setTitle(initial)
    onClose()
  }
  return (
    <Dialog
      open={open}
      onClose={close}
      title={heading}
      footer={
        <>
          <Button onClick={close}>{t('action.cancel')}</Button>
          <Button variant="primary" type="submit" form={formId}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault()
          const found = await onSubmit(title)
          setIssues(found)
          if (!found.length) {
            setTitle('')
            onClose()
          }
        }}
      >
        <TextField label={t('pkg.section.title')} hint={hint} value={title} required autoFocus onChange={(e) => setTitle(e.target.value)} />
        <IssueList issues={issues} />
      </form>
    </Dialog>
  )
}

export function PublishDialog({
  open,
  data,
  pv,
  author,
  onClose,
  onPublished,
}: {
  open: boolean
  data: LibraryData
  pv: PackageVersion
  author: Author
  onClose: () => void
  onPublished: () => void
}) {
  const { t } = useI18n()
  const exec = usePackageCommand()
  const [comment, setComment] = useState('')
  const [issues, setIssues] = useState<ValidationIssue[]>([])
  const outdated = findOutdatedReferences(data, pv).length
  const formId = 'pkg-publish-form'
  const close = () => {
    setComment('')
    setIssues([])
    onClose()
  }
  return (
    <Dialog
      open={open}
      onClose={close}
      title={t('pkg.publish.title', { n: pv.versionNumber })}
      footer={
        <>
          <Button onClick={close}>{t('action.cancel')}</Button>
          <Button variant="primary" type="submit" form={formId}>
            {t('pkg.publish.submit')}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault()
          const found = await exec(publishPackageVersion(data, pv.id, comment, author))
          setIssues(found)
          if (!found.length) {
            setComment('')
            onPublished()
          }
        }}
      >
        <p className="text-neutral-800">{t('pkg.publish.intro', { n: pv.versionNumber })}</p>
        {outdated > 0 && (
          <p className="rounded border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-amber-900">
            {t('pkg.publish.outdatedWarning', { count: outdated })}
          </p>
        )}
        <TextArea
          label={t('pkg.publish.comment')}
          hint={t('pkg.publish.commentHint')}
          value={comment}
          required
          autoFocus
          onChange={(e) => setComment(e.target.value)}
        />
        <p className="text-xs text-neutral-700">{t('pkg.publish.as', { author: authorText(author) })}</p>
        <IssueList issues={issues} />
      </form>
    </Dialog>
  )
}

export function RequirementPicker({
  open,
  data,
  pv,
  parent,
  targetName,
  onClose,
}: {
  open: boolean
  data: LibraryData
  pv: PackageVersion
  parent: NodePath
  targetName: string
  onClose: () => void
}) {
  const { t } = useI18n()
  const exec = usePackageCommand()
  const [query, setQuery] = useState('')
  const [issues, setIssues] = useState<ValidationIssue[]>([])
  const [added, setAdded] = useState('')
  const list = useMemo(() => addableRequirements(data, pv, query), [data, pv, query])
  const close = () => {
    setQuery('')
    setIssues([])
    setAdded('')
    onClose()
  }
  return (
    <Dialog open={open} onClose={close} title={t('pkg.picker.title')} footer={<Button onClick={close}>{t('action.close')}</Button>}>
      <div className="flex flex-col gap-3">
        <p className="text-neutral-800">{t('pkg.picker.target', { name: targetName })}</p>
        <TextField
          type="search"
          label={t('pkg.picker.search')}
          hint={t('pkg.picker.searchHint')}
          value={query}
          autoFocus
          onChange={(e) => setQuery(e.target.value)}
        />
        <p className="text-xs text-neutral-700" aria-live="polite">
          {added ? t('pkg.picker.added', { name: added }) : plural(t, 'pkg.picker.count', list.length)}
        </p>
        <IssueList issues={issues} />
        {list.length === 0 ? (
          <p className="text-neutral-700">{t('pkg.picker.empty')}</p>
        ) : (
          <ul className="max-h-[50dvh] divide-y divide-neutral-200 overflow-y-auto rounded border border-neutral-200">
            {list.map(({ requirement, version }) => (
              <li key={requirement.id} className="flex items-start justify-between gap-3 px-2.5 py-2">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-mono text-xs font-medium text-neutral-800">{requirement.code}</span>
                    <span className="text-xs text-neutral-700">{t('pkg.versionShort', { n: version.versionNumber })}</span>
                    <ObligationBadge obligation={version.obligation} />
                  </p>
                  <p className="mt-0.5 break-words text-neutral-900">{version.title}</p>
                </div>
                <Button
                  size="sm"
                  aria-label={t('pkg.aria.pick', { name: requirement.code ?? version.title })}
                  onClick={async () => {
                    const found = await exec(addRequirementReference(data, pv.id, parent, version.id))
                    setIssues(found)
                    if (!found.length) setAdded(requirement.code ?? version.title)
                  }}
                >
                  {t('pkg.picker.add')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  )
}
