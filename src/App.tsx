import { useState } from 'react'
import type { Language } from './core/models'
import { MemoryRepository } from './storage/memoryRepository'
import type { Repository } from './storage/repository'
import { createIndexedDbRepository } from './storage/indexeddb'
import { I18nProvider } from './ui/i18n/I18nProvider'
import { AppShell } from './ui/layout/AppShell'
import { RouteView } from './ui/Router'
import { useHashRoute } from './ui/routing'
import { RepositoryProvider } from './ui/storage/RepositoryProvider'
import { LibraryProvider } from './ui/storage/LibraryProvider'
import { LinkedFileProvider } from './ui/storage/LinkedFileProvider'
import { useRepository } from './ui/storage/RepositoryContext'
import { useLibrary } from './ui/storage/LibraryContext'

/** IndexedDB working store (not a backup). */
function createRepository(): Repository {
  // Dev-only: ?demo=unexported shows the unexported-changes state (removed from production builds).
  if (import.meta.env.DEV && new URLSearchParams(window.location.search).get('demo') === 'unexported') {
    return new MemoryRepository({
      initialStatus: { lastSavedAt: '2026-12-27T19:08:00Z', lastExportedAt: '2026-12-20T08:00:00Z', changedSinceExport: true },
    })
  }
  return createIndexedDbRepository()
}

function Shell() {
  const route = useHashRoute()
  const { status } = useRepository()
  const { data } = useLibrary()
  return (
    <AppShell route={route} status={status} libraryName={data?.library.name}>
      <RouteView route={route} />
    </AppShell>
  )
}

export default function App({ repository, initialLanguage }: { repository?: Repository; initialLanguage?: Language }) {
  const [repo] = useState(() => repository ?? createRepository())
  return (
    <I18nProvider initialLanguage={initialLanguage}>
      <RepositoryProvider repository={repo}>
        <LibraryProvider>
          <LinkedFileProvider>
            <Shell />
          </LinkedFileProvider>
        </LibraryProvider>
      </RepositoryProvider>
    </I18nProvider>
  )
}
