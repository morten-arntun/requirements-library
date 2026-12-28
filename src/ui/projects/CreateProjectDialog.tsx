import { useState } from 'react'
import type { ValidationIssue } from '../../core/validation/schemaValidator'
import { createProject } from '../../modules/projects'
import { Button, Dialog, TextField } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { issueText, usePackageCommand } from '../packages/helpers'
import { TextArea } from '../packages/shared'
import { navigate } from '../routing'
import { useLibrary } from '../storage/LibraryContext'

export function CreateProjectDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n()
  const { data } = useLibrary()
  const exec = usePackageCommand()
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [issues, setIssues] = useState<ValidationIssue[]>([])
  const formId = 'project-create-form'

  const close = () => {
    setCode('')
    setName('')
    setDescription('')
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
      title={t('project.create.title')}
      footer={
        <>
          <Button onClick={close}>{t('action.cancel')}</Button>
          <Button variant="primary" type="submit" form={formId}>
            {t('project.create.submit')}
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
          if (!data) return
          const r = createProject(data, { code, name, description })
          const found = await exec(r)
          setIssues(found)
          if (!found.length && r.ok) {
            close()
            navigate({ view: 'projects', id: r.projectId })
          }
        }}
      >
        <TextField
          label={t('project.field.code')}
          hint={t('project.field.codeHint')}
          value={code}
          required
          maxLength={32}
          autoComplete="off"
          spellCheck={false}
          className="font-mono"
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          error={fieldError('/code')}
        />
        <TextField
          label={t('project.field.name')}
          hint={t('project.field.nameHint')}
          value={name}
          required
          onChange={(e) => setName(e.target.value)}
          error={fieldError('/name')}
        />
        <TextArea label={t('project.field.description')} value={description} onChange={(e) => setDescription(e.target.value)} />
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
