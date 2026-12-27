import type { Author } from '../../core/models'

/** True only for absolute http(s) URLs; everything else is plain text. */
export function isHttpUrl(s: string): boolean {
  if (!/^https?:\/\//i.test(s)) return false
  try {
    const u = new URL(s)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

export function authorLabel(a: Author): string {
  return [a.name, a.title].filter(Boolean).join(', ')
}
