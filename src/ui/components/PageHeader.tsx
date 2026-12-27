import type { ReactNode } from 'react'

export const PAGE_TITLE_ID = 'page-title'

/** View heading. Receives focus after navigation so screen readers announce the new view. */
export function PageHeader({ title, intro, actions }: { title: ReactNode; intro?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-neutral-200 pb-3">
      <div className="min-w-0">
        <h1 id={PAGE_TITLE_ID} tabIndex={-1} className="text-xl font-semibold text-neutral-900">
          {title}
        </h1>
        {intro && <p className="mt-1 text-sm text-neutral-700">{intro}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Panel({ title, children, className }: { title: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={['min-w-0 rounded border border-neutral-200 bg-white', className].filter(Boolean).join(' ')}>
      <h2 className="border-b border-neutral-200 px-3 py-2 text-sm font-semibold text-neutral-800">{title}</h2>
      <div className="p-3">{children}</div>
    </section>
  )
}
