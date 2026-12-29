import { verificationMethods, type VerificationMethod } from '../../modules/requirements'
import { Select } from '../components'
import { useI18n } from '../i18n/I18nContext'

export function VerificationField({ value, onChange }: {
  value?: VerificationMethod
  onChange: (value: VerificationMethod | undefined) => void
}) {
  const { t } = useI18n()
  return <Select
    label={t('req.field.verificationMethod')}
    value={value ?? ''}
    onChange={event => onChange(verificationMethods.find(method => method === event.target.value))}
    options={[
      { value: '', label: t('verification.unspecified') },
      ...verificationMethods.map(method => ({ value: method, label: t(`verification.${method}`) })),
    ]}
  />
}
