/** Current time as UTC ISO 8601 with second precision, e.g. 2026-12-27T19:08:00Z. */
export function nowUtc(date: Date = new Date()): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z')
}

/** Display format, fixed for all languages: YYYY-MM-DD. */
export function formatDate(iso: string): string {
  return iso.slice(0, 10)
}

export function newId(): string {
  return crypto.randomUUID()
}
