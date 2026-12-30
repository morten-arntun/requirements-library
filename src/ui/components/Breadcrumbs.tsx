import { Fragment } from 'react'
import { previousHash } from '../routing'

export interface Crumb {
  label: string
  /** Omitted for the current page (the last item). */
  href?: string
}

/** Path navigation above the page title: «Prosjekter › P-1 › BMS-INSTALL › DEMO-SD-0001». */
export function Breadcrumbs({ items, label }: { items: Crumb[]; label: string }) {
  return (
    <nav aria-label={label} className="mb-2" data-testid="breadcrumbs">
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
        {items.map((c, i) => (
          <Fragment key={`${i}-${c.label}`}>
            {i > 0 && (
              <li aria-hidden="true" className="text-neutral-500">
                ›
              </li>
            )}
            <li className="min-w-0 break-words">
              {c.href && i < items.length - 1 ? (
                <a
                  href={c.href}
                  onClick={(e) => {
                    // Going back to the page you came from: use the history, so Back is not doubled.
                    if (c.href === previousHash()) {
                      e.preventDefault()
                      history.back()
                    }
                  }}
                  className="font-medium text-accent-700 underline underline-offset-2"
                >
                  {c.label}
                </a>
              ) : (
                <span aria-current="page" className="text-neutral-800">
                  {c.label}
                </span>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  )
}
