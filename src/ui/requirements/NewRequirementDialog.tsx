import { useState } from 'react'
import { createRequirement, subjectAreas, type Obligation, type VerificationMethod } from '../../modules/requirements'
import { VerificationField } from './VerificationField'
import { Button, Dialog, Select, TextField } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { navigate } from '../routing'
import { CategoryPicker } from './CategoryPicker'
import { IssueList, TextArea } from './parts'
import { useOps } from './useOps'

export function NewRequirementDialog({ open, onClose, defaultAreaId }: { open: boolean; onClose: () => void; defaultAreaId?: string }) {
  const { t } = useI18n()
  const { data, run, issues, clearIssues, busy } = useOps()
  const areas = data ? subjectAreas(data) : []
  const [areaId, setAreaId] = useState('')
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [obligation, setObligation] = useState<Obligation>('shall')
  const [method, setMethod] = useState<VerificationMethod>()
  const [categoryIds, setCategoryIds] = useState<string[]>([])
  const effectiveArea = areaId || defaultAreaId || areas[0]?.id || ''

  const close = () => {
    clearIssues()
    setTitle('')
    setText('')
    setAreaId('')
    setObligation('shall')
    setMethod(undefined)
    setCategoryIds([])
    onClose()
  }

  const create = async () => {
    const r = await run((d, ctx) => createRequirement(d, { primarySubjectAreaId: effectiveArea, categoryIds, title, text, obligation, verificationMethod: method }, ctx))
    if (r) {
      close()
      navigate({ view: 'requirement', id: r.requirementId })
    }
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title={t('req.new.title')}
      footer={
        <>
          <Button onClick={close}>{t('action.cancel')}</Button>
          <Button variant="primary" onClick={create} disabled={busy}>
            {t('req.new.create')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-neutral-700">{t('req.new.intro')}</p>
        <Select
          label={t('req.field.subjectArea')}
          value={effectiveArea}
          onChange={(e) => setAreaId(e.target.value)}
          options={areas.map((a) => ({ value: a.id, label: `${a.subjectPrefix} – ${a.name}` }))}
        />
        <TextField label={t('req.field.title')} value={title} onChange={(e) => setTitle(e.target.value)} required />
        <TextArea label={t('req.field.text')} value={text} onChange={(e) => setText(e.target.value)} required rows={5} />
        <Select
          label={t('req.field.obligation')}
          value={obligation}
          onChange={(e) => setObligation(e.target.value as Obligation)}
          options={[
            { value: 'shall', label: t('obligation.shall') },
            { value: 'should', label: t('obligation.should') },
          ]}
        />
        <VerificationField value={method} onChange={setMethod} />
        {data && <CategoryPicker data={data} value={categoryIds} onChange={setCategoryIds} />}
        <IssueList issues={issues} />
      </div>
    </Dialog>
  )
}
