import type { MessageKey } from '../../i18n'
import { Panel } from '../components'
import { useI18n } from '../i18n/I18nContext'

/** What the app stores, and why. Keep in step with docs/privacy.md and every storageKey() in src/. */
const STORED = ['library', 'drafts', 'held', 'author', 'language', 'theme', 'display', 'demo'] as const

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="text-sm font-semibold text-neutral-900">{title}</h3>
      {children}
    </section>
  )
}

/** Settings › «Personvern og lagring». */
export function PrivacySettings() {
  const { t } = useI18n()
  const p = (k: string) => t(`privacy.${k}` as MessageKey)
  return (
    <Panel title={p('title')}>
      <div className="flex flex-col gap-5 text-sm text-neutral-800" data-testid="privacy-settings">
        <p className="rounded border border-accent-200 bg-accent-50 px-3 py-2 text-accent-900">{p('summary')}</p>
        <Section title={p('telemetry.title')}>
          <p>{p('telemetry.body')}</p>
        </Section>
        <Section title={p('stored.title')}>
          <p>{p('stored.intro')}</p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-300 text-neutral-700">
                  <th className="py-1.5 pr-3 font-medium">{p('col.what')}</th>
                  <th className="py-1.5 pr-3 font-medium">{p('col.why')}</th>
                  <th className="py-1.5 pr-3 font-medium">{p('col.how')}</th>
                  <th className="py-1.5 font-medium">{p('col.until')}</th>
                </tr>
              </thead>
              <tbody>
                {STORED.map((k) => (
                  <tr key={k} className="border-b border-neutral-200 align-top">
                    <td className="py-1.5 pr-3 font-medium text-neutral-900">{p(`row.${k}.what`)}</td>
                    <td className="py-1.5 pr-3">{p(`row.${k}.why`)}</td>
                    <td className="py-1.5 pr-3">{p(`row.${k}.how`)}</td>
                    <td className="py-1.5">{p(`row.${k}.until`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
        <Section title={p('network.title')}>
          <p>{p('network.hosting')}</p>
          <p className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-amber-950">{p('network.url')}</p>
        </Section>
        <Section title={p('leaving.title')}>
          <p>{p('leaving.body')}</p>
        </Section>
        <Section title={p('cookies.title')}>
          <p>{p('cookies.body')}</p>
        </Section>
        <Section title={p('delete.title')}>
          <p>{p('delete.body')}</p>
        </Section>
      </div>
    </Panel>
  )
}
