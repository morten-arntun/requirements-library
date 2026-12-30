import { useMemo, useState } from 'react'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import { createPackage, packageVersionsOf, referencedVersionIds, sortedPackages } from '../../modules/packages'
import { Button, Dialog, Select, TextField } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { navigate } from '../routing'
import { useAuthor } from '../settings/author'
import { useLibrary } from '../storage/LibraryContext'
import { issueText, usePackageCommand } from './helpers'
import { TextArea } from './shared'

/** New package, empty or as a copy of another package version («Start fra»). */
export function CreatePackageDialog({ open, onClose, fromVersionId: initialFrom = '' }: { open: boolean; onClose: () => void; fromVersionId?: string }) {
  const { t } = useI18n()
  const { data } = useLibrary()
  const [author] = useAuthor()
  const exec = usePackageCommand()
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [from, setFrom] = useState(initialFrom)
  const [lastInitial, setLastInitial] = useState(initialFrom)
  if (initialFrom !== lastInitial) {
    setLastInitial(initialFrom)
    setFrom(initialFrom)
  }
  const sources = useMemo(
    () =>
      data
        ? sortedPackages(data).flatMap((p) =>
            [...packageVersionsOf(data, p.id)].reverse().map((v) => ({
              value: v.id,
              label: `${p.code} – ${p.name}, ${t('pkg.versionLabel', { n: v.versionNumber }).toLowerCase()} (${t(`status.${v.status}`).toLowerCase()}, ${t('pkg.tree.count', { count: referencedVersionIds(v).length })})`,
            })),
          )
        : [],
    [data, t],
  )
  const [issues, setIssues] = useState<ValidationIssue[]>([])
  const formId = 'pkg-create-form'

  const close = () => {
    setCode('')
    setName('')
    setDescription('')
    setFrom(initialFrom)
    setIssues([])
    onClose()
  }

  const fieldError = (path: string) => {
    const i = issues.find((x) => x.path === path)
    return i ? issueText(t, i) : undefined
  }
  const otherIssues = issues.filter((x) => x.path !== '/code' && x.path !== '/name')

  return (
    <Dialog
      open={open}
      onClose={close}
      title={t('pkg.create.title')}
      footer={
        <>
          <Button onClick={close}>{t('action.cancel')}</Button>
          <Button variant="primary" type="submit" form={formId}>
            {t('pkg.create.submit')}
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
          if (!data || !author) return
          const r = createPackage(data, { code, name, description, ...(from ? { fromVersionId: from } : {}) }, author)
          const found = await exec(r)
          setIssues(found)
          if (!found.length && r.ok) {
            close()
            navigate({ view: 'packages', id: r.packageId })
          }
        }}
      >
        <TextField
          label={t('pkg.field.code')}
          hint={t('pkg.field.codeHint')}
          value={code}
          required
          autoComplete="off"
          spellCheck={false}
          className="font-mono"
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          error={fieldError('/code')}
        />
        <TextField label={t('pkg.field.name')} value={name} required onChange={(e) => setName(e.target.value)} error={fieldError('/name')} />
        <TextArea label={t('pkg.field.description')} value={description} onChange={(e) => setDescription(e.target.value)} />
        {sources.length > 0 && (
          <Select
            label={t('pkg.create.from')}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            options={[{ value: '', label: t('pkg.create.fromEmpty') }, ...sources]}
          />
        )}
        {from && <p className="text-xs text-neutral-700">{t('pkg.create.fromHint')}</p>}
        {otherIssues.length > 0 && (
          <ul role="alert" className="text-sm text-red-700">
            {otherIssues.map((i, n) => (
              <li key={n}>{issueText(t, i)}</li>
            ))}
          </ul>
        )}
      </form>
    </Dialog>
  )
}
