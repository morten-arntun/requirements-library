/** Current time as UTC ISO 8601 with second precision, e.g. 2026-12-27T19:08:00Z. */
export function nowUtc(date: Date = new Date()): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z')
}

/** Display format, fixed for all languages: YYYY-MM-DD. */
export function formatDate(iso: string): string {
  return iso.slice(0, 10)
}

/** Display format with time in local time, fixed for all languages: YYYY-MM-DD HH:MM:SS. */
export function formatDateTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

export function newId(): string {
  return crypto.randomUUID()
}
