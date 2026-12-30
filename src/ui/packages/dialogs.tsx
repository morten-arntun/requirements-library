import { useMemo, useState } from 'react'
import type { Author, LibraryData, PackageVersion } from '../../core/models'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import { addableRequirements, findOutdatedReferences, publishPackageVersion, type NodePath, addRequirementReference, addRequirementReferences } from '../../modules/packages'
import { subjectAreas } from '../../modules/requirements'
import { Button, Dialog, ObligationBadge, Select, TextField } from '../components'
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
  const [areaId, setAreaId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [issues, setIssues] = useState<ValidationIssue[]>([])
  const [added, setAdded] = useState('')
  const list = useMemo(
    () => addableRequirements(data, pv, query, { areaId: areaId || undefined, categoryId: categoryId || undefined }),
    [data, pv, query, areaId, categoryId],
  )
  const areas = subjectAreas(data)
  const categories = useMemo(() => (areaId ? categoriesUnder(data, areaId) : []), [data, areaId])
  const shownIds = list.map((i) => i.version.id)
  // Only count selections that are still listed (filters may hide or the add may consume them).
  const picked = shownIds.filter((id) => selected.includes(id))
  const allShown = shownIds.length > 0 && picked.length === shownIds.length
  const close = () => {
    setQuery('')
    setAreaId('')
    setCategoryId('')
    setSelected([])
    setIssues([])
    setAdded('')
    onClose()
  }
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  const addMany = async (ids: string[]) => {
    const found = await exec(addRequirementReferences(data, pv.id, parent, ids))
    setIssues(found)
    if (!found.length) {
      setSelected([])
      setAdded(t('pkg.picker.addedMany', { count: ids.length }))
    }
  }
  return (
    <Dialog
      open={open}
      onClose={close}
      title={t('pkg.picker.title')}
      footer={
        <>
          <Button onClick={close}>{t('action.close')}</Button>
          <Button variant="primary" disabled={!picked.length} onClick={() => void addMany(picked)} data-testid="pkg-picker-add-selected">
            {t('pkg.picker.addSelected', { count: picked.length })}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-neutral-800">{t('pkg.picker.target', { name: targetName })}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label={t('pkg.picker.area')}
            value={areaId}
            onChange={(e) => {
              setAreaId(e.target.value)
              setCategoryId('')
            }}
            options={[{ value: '', label: t('pkg.picker.allAreas') }, ...areas.map((a) => ({ value: a.id, label: `${a.subjectPrefix} – ${a.name}` }))]}
          />
          <Select
            label={t('pkg.picker.category')}
            value={categoryId}
            disabled={!areaId}
            onChange={(e) => setCategoryId(e.target.value)}
            options={[{ value: '', label: t('pkg.picker.allCategories') }, ...categories.map((c) => ({ value: c.id, label: c.label }))]}
          />
        </div>
        <TextField
          type="search"
          label={t('pkg.picker.search')}
          hint={t('pkg.picker.searchHint')}
          value={query}
          autoFocus
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-neutral-700" aria-live="polite">
            {added || plural(t, 'pkg.picker.count', list.length)}
          </p>
          {list.length > 0 && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={allShown}
                onChange={() => setSelected(allShown ? selected.filter((id) => !shownIds.includes(id)) : [...new Set([...selected, ...shownIds])])}
              />
              {t('pkg.picker.selectAll', { count: list.length })}
            </label>
          )}
        </div>
        <IssueList issues={issues} />
        {list.length === 0 ? (
          <p className="text-neutral-700">{t('pkg.picker.empty')}</p>
        ) : (
          <ul className="max-h-[50dvh] divide-y divide-neutral-200 overflow-y-auto rounded border border-neutral-200">
            {list.map(({ requirement, version }) => (
              <li key={requirement.id} className="flex items-start justify-between gap-3 px-2.5 py-2">
                <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={selected.includes(version.id)}
                    onChange={() => toggle(version.id)}
                    aria-label={t('pkg.aria.select', { name: requirement.code ?? version.title })}
                  />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-mono text-xs font-medium text-neutral-800">{requirement.code}</span>
                      <span className="text-xs text-neutral-700">{t('pkg.versionShort', { n: version.versionNumber })}</span>
                      <ObligationBadge obligation={version.obligation} />
                    </span>
                    <span className="mt-0.5 block break-words text-neutral-900">{version.title}</span>
                  </span>
                </label>
                <Button
                  size="sm"
                  aria-label={t('pkg.aria.pick', { name: requirement.code ?? version.title })}
                  onClick={async () => {
                    const found = await exec(addRequirementReference(data, pv.id, parent, version.id))
                    setIssues(found)
                    if (!found.length) setAdded(t('pkg.picker.added', { name: requirement.code ?? version.title }))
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

/** Categories below a subject area at any depth, labelled with their path. */
function categoriesUnder(data: LibraryData, areaId: string): { id: string; label: string }[] {
  const byId = new Map(data.categories.map((c) => [c.id, c]))
  const out: { id: string; label: string }[] = []
  for (const c of data.categories) {
    const names: string[] = []
    let cur: typeof c | undefined = c
    while (cur?.parentId) {
      names.unshift(cur.name)
      cur = byId.get(cur.parentId)
    }
    if (cur?.id === areaId && names.length) out.push({ id: c.id, label: names.join(' › ') })
  }
  return out.sort((a, b) => a.label.localeCompare(b.label, 'nb'))
}
