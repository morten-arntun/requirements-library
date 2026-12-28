import type { LibraryData } from '../../core/models'
import { categoryOptions } from './categories'
import { useI18n } from '../i18n/I18nContext'

/** Checkbox list for a requirement's categories (in addition to its primary subject area). */
export function CategoryPicker({ data, value, onChange }: { data: LibraryData; value: string[]; onChange: (ids: string[]) => void }) {
  const { t } = useI18n()
  const options = categoryOptions(data)
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id])
  return (
    <fieldset>
      <legend className="text-sm font-medium text-neutral-800">{t('req.field.categories')}</legend>
      <p className="text-xs text-neutral-700">{t('req.field.categoriesHint')}</p>
      {options.length === 0 ? (
        <p className="mt-1 text-sm text-neutral-700">{t('req.classification.noCategories')}</p>
      ) : (
        <ul className="mt-1 flex max-h-56 flex-col gap-1 overflow-y-auto">
          {options.map((c) => (
            <li key={c.id}>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-0.5 size-4 accent-accent-700" checked={value.includes(c.id)} onChange={() => toggle(c.id)} />
                <span className="break-words">{c.path}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  )
}
