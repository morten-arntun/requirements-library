import type { LibraryData } from '../../core/models'
import { childCategories, subjectAreas } from '../../modules/requirements'

/** All non-top-level categories with their full path, e.g. "Building automation / BACnet / Trends". */
export function categoryOptions(data: LibraryData): { id: string; path: string }[] {
  const out: { id: string; path: string }[] = []
  const walk = (parentId: string, prefix: string) => {
    for (const c of childCategories(data, parentId)) {
      const path = `${prefix} / ${c.name}`
      out.push({ id: c.id, path })
      walk(c.id, path)
    }
  }
  for (const a of subjectAreas(data)) walk(a.id, a.name)
  return out
}

export function categoryPath(data: LibraryData, id: string): string | undefined {
  return categoryOptions(data).find((c) => c.id === id)?.path
}
