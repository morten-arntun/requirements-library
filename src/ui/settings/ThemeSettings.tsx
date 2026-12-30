import { Panel, cx } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { useThemePreference, type ThemePreference } from './theme'

const OPTIONS: ThemePreference[] = ['system', 'light', 'dark']

/** Settings › Utseende: «Følg systemet» (default), «Lys» or «Mørk». */
export function ThemeSettings() {
  const { t } = useI18n()
  const [pref, setPref] = useThemePreference()
  return (
    <Panel title={t('theme.title')}>
      <fieldset className="flex flex-col gap-2 text-sm" data-testid="theme-settings">
        <legend className="mb-2 text-neutral-800">{t('theme.intro')}</legend>
        <div className="flex flex-wrap gap-2" role="presentation">
          {OPTIONS.map((o) => (
            <label
              key={o}
              className={cx(
                'flex cursor-pointer items-center gap-2 rounded border px-3 py-1.5',
                pref === o ? 'border-accent-700 bg-accent-50 font-medium text-accent-800' : 'border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-50',
              )}
            >
              <input type="radio" name="theme" value={o} checked={pref === o} onChange={() => setPref(o)} className="accent-accent-700" />
              {t(`theme.${o}`)}
            </label>
          ))}
        </div>
        <p className="text-xs text-neutral-700">{t('theme.hint')}</p>
      </fieldset>
    </Panel>
  )
}
