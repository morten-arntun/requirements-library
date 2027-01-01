/**
 * Import from a URL: an HTTPS address that serves the file with CORS, e.g. a raw GitHub file,
 * a GitHub Pages site or a public Nextcloud share link ending in /download.
 * No cookies or credentials are sent. The size limit is checked while reading.
 */
export class UrlImportError extends Error {
  readonly code: 'url.invalid' | 'url.network' | 'url.status' | 'url.tooLarge'
  readonly params: Record<string, string | number>
  constructor(code: UrlImportError['code'], params: Record<string, string | number> = {}) {
    super(code)
    this.code = code
    this.params = params
  }
}

/** github.com/<owner>/<repo>/blob/<ref>/<path> → raw.githubusercontent.com/<owner>/<repo>/<ref>/<path> */
export function normaliseUrl(input: string, base = typeof location === 'undefined' ? 'https://localhost/' : location.href): URL {
  let url: URL
  try {
    url = new URL(input.trim(), base)
  } catch {
    throw new UrlImportError('url.invalid')
  }
  const sameOrigin = typeof location !== 'undefined' && url.origin === location.origin
  if (url.protocol !== 'https:' && !sameOrigin) throw new UrlImportError('url.invalid')
  const m = url.hostname === 'github.com' && url.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/(.+)$/)
  if (m) url = new URL(`https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}`)
  return url
}

export async function fetchImportFile(input: string, maxBytes: number, fetcher: typeof fetch = fetch): Promise<File> {
  const url = normaliseUrl(input)
  let res: Response
  try {
    res = await fetcher(url.href, { credentials: 'omit', cache: 'no-store', redirect: 'follow' })
  } catch (e) {
    throw new UrlImportError('url.network', { message: e instanceof Error ? e.message : String(e) })
  }
  if (!res.ok) throw new UrlImportError('url.status', { status: res.status })
  const declared = Number(res.headers.get('content-length') ?? 0)
  if (declared > maxBytes) throw new UrlImportError('url.tooLarge', { maxMB: Math.round(maxBytes / 1048576) })
  const reader = res.body?.getReader()
  const parts: Uint8Array[] = []
  let total = 0
  if (reader) {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.length
      if (total > maxBytes) {
        await reader.cancel()
        throw new UrlImportError('url.tooLarge', { maxMB: Math.round(maxBytes / 1048576) })
      }
      parts.push(value)
    }
  } else parts.push(new Uint8Array(await res.arrayBuffer()))
  const name = decodeURIComponent(url.pathname.split('/').filter(Boolean).at(-1) ?? 'import.json')
  const zip = /\.zip$/i.test(name) || (res.headers.get('content-type') ?? '').includes('zip')
  // A ZIP is passed on marked as such and refused by the import (JSON only).
  return new File(parts as BlobPart[], name, { type: zip ? 'application/zip' : 'application/json' })
}
