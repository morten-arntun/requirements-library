/**
 * Input review for pasted or selected SVG (docs/svg.md#input-and-review).
 *
 * Reads the input with a strict, self-contained XML reader (no DOM, no DTD, no custom entities,
 * no network), removes only content that cannot affect the drawing (comments, editor metadata,
 * editor namespaces and attributes), converts inline styles of allowed presentation properties to
 * attributes, then serialises the result and validates that exact string with the static policy.
 * Anything else, including unknown styling, is rejected rather than guessed.
 */
import { checkSvg, SVG_LIMITS, SVG_POLICY_VERSION, type SvgFailure } from './policy'

export type RemovalCategory = 'comments' | 'editorMetadata' | 'editorAttributes' | 'namespaces' | 'stylesConverted' | 'xmlDeclaration'

export type SvgReview =
  | { status: 'clean'; svg: string; sanitizationVersion: string }
  | { status: 'modified'; svg: string; sanitizationVersion: string; removals: Partial<Record<RemovalCategory, number>> }
  | { status: 'rejected'; failures: SvgFailure[] }

/** Upper bound for pasted or selected input, checked before parsing. */
export const SVG_INPUT_MAX_BYTES = 1_048_576

const SVG_NS = 'http://www.w3.org/2000/svg'
/** Presentation properties that may be moved from style="" to attributes. */
const STYLE_PROPERTIES = new Set([
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin',
  'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'opacity', 'font-family', 'font-size', 'font-weight',
  'font-style', 'text-anchor', 'dominant-baseline', 'vector-effect', 'stop-color', 'stop-opacity',
  'marker-start', 'marker-mid', 'marker-end',
])
/** Style properties editors write that never change a static drawing in this profile. */
const NEUTRAL_STYLE = /^(?:-inkscape-|-webkit-|-moz-)|^(?:font-variant|font-stretch|font-variant-ligatures|font-variant-caps|font-variant-numeric|font-variant-east-asian|font-feature-settings|line-height|letter-spacing|word-spacing|writing-mode|direction|text-decoration|paint-order|marker|display|visibility|color|overflow|isolation|mix-blend-mode|solid-color|solid-opacity|color-interpolation|color-interpolation-filters|color-rendering|image-rendering|shape-rendering|text-rendering|enable-background|stop-color-opacity|text-align|font-kerning|text-orientation|inline-size|white-space)$/
/** Neutral values for properties above that must be neutral to be dropped safely. */
const NEUTRAL_VALUE: Record<string, RegExp> = {
  display: /^inline$/,
  visibility: /^visible$/,
  overflow: /^(visible|hidden)$/,
  'mix-blend-mode': /^normal$/,
  isolation: /^auto$/,
  'text-decoration': /^none$/,
  'paint-order': /^normal$/,
  marker: /^none$/,
  'letter-spacing': /^(0|0px|normal)$/,
  'word-spacing': /^(0|0px|normal)$/,
  'writing-mode': /^(lr-tb|lr|horizontal-tb)$/,
  direction: /^ltr$/,
  'line-height': /.*/,
}
const EDITOR_ELEMENTS = new Set(['metadata'])
const EDITOR_PREFIXES = new Set(['inkscape', 'sodipodi', 'sketch', 'serif', 'cc', 'dc', 'rdf', 'figma', 'xlink-editor'])

interface El { name: string; attrs: [string, string][]; children: (El | string)[] }

class Reject extends Error {
  readonly failure: SvgFailure
  constructor(failure: SvgFailure) {
    super(failure.code)
    this.failure = failure
  }
}
const reject = (kind: SvgFailure['kind'], code: string, params: Record<string, string | number> = {}): never => {
  throw new Reject({ kind, code, params })
}

/** Reads pasted text or file bytes (UTF-8 only). */
export function decodeSvgInput(input: string | ArrayBuffer | Uint8Array): string | undefined {
  if (typeof input === 'string') return input
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  if (bytes.length > SVG_INPUT_MAX_BYTES) return undefined
  // Compressed SVGZ starts with the gzip magic number; never inflate it.
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) return undefined
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return undefined
  }
}

/** Reviews one SVG input. Never throws. */
export function reviewSvg(input: string | undefined): SvgReview {
  if (input === undefined) return { status: 'rejected', failures: [{ kind: 'structure', code: 'svg.reason.encoding', params: {} }] }
  const removals: Partial<Record<RemovalCategory, number>> = {}
  const removed = (c: RemovalCategory, n = 1) => (removals[c] = (removals[c] ?? 0) + n)
  try {
    if (new TextEncoder().encode(input).length > SVG_INPUT_MAX_BYTES) reject('limit', 'svg.reason.inputBytes', { max: SVG_INPUT_MAX_BYTES })
    const root = parse(input.replace(/\r\n?/g, '\n'), removed)
    clean(root, removed, true)
    const svg = serialise(root)
    const check = checkSvg(svg)
    if (!check.ok) return { status: 'rejected', failures: check.failures }
    return Object.keys(removals).length
      ? { status: 'modified', svg, sanitizationVersion: SVG_POLICY_VERSION, removals }
      : { status: 'clean', svg, sanitizationVersion: SVG_POLICY_VERSION }
  } catch (e) {
    if (e instanceof Reject) return { status: 'rejected', failures: [e.failure] }
    return { status: 'rejected', failures: [{ kind: 'structure', code: 'svg.reason.malformed', params: {} }] }
  }
}

function decode(raw: string): string {
  if (raw.includes('<')) reject('structure', 'svg.reason.malformed')
  return raw.replace(/&([^;\s&]{0,10});?/g, (m, body: string) => {
    if (!m.endsWith(';')) reject('structure', 'svg.reason.malformed')
    const named: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }
    if (body in named) return named[body]
    const num = /^#x([0-9a-fA-F]{1,6})$/.exec(body) ?? /^#([0-9]{1,7})$/.exec(body)
    if (!num) return reject('structure', 'svg.reason.entity')
    const cp = parseInt(num[1], body[1] === 'x' ? 16 : 10)
    if (cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) reject('structure', 'svg.reason.malformed')
    return String.fromCodePoint(cp)
  })
}

function parse(src: string, removed: (c: RemovalCategory, n?: number) => void): El {
  let pos = 0
  if (src.charCodeAt(0) === 0xfeff) pos = 1
  const decl = /^\s*<\?xml\s[^?]*\?>/.exec(src.slice(pos))
  if (decl) {
    if (!/^\s*<\?xml\s+version\s*=\s*(["'])1\.[0-9]\1(?:\s+encoding\s*=\s*(["'])(?:UTF-8|utf-8)\2)?(?:\s+standalone\s*=\s*(["'])(?:yes|no)\3)?\s*\?>$/.test(decl[0]))
      reject('structure', 'svg.reason.encoding')
    pos += decl[0].length
    removed('xmlDeclaration')
  }
  const stack: El[] = []
  let root: El | undefined
  let elements = 0
  const NAME = /^[A-Za-z_][A-Za-z0-9_.:-]*/
  while (pos < src.length) {
    const lt = src.indexOf('<', pos)
    const chunk = src.slice(pos, lt < 0 ? src.length : lt)
    if (chunk) {
      const top = stack[stack.length - 1]
      const text = decode(chunk)
      if (top) top.children.push(text)
      else if (text.trim()) reject('structure', 'svg.reason.malformed')
    }
    if (lt < 0) break
    pos = lt
    if (src.startsWith('<!--', pos)) {
      const end = src.indexOf('-->', pos + 4)
      if (end < 0) reject('structure', 'svg.reason.malformed')
      removed('comments')
      pos = end + 3
      continue
    }
    if (src.startsWith('<!DOCTYPE', pos) || src.startsWith('<!ENTITY', pos)) reject('structure', 'svg.reason.doctype')
    if (src.startsWith('<![CDATA[', pos)) reject('structure', 'svg.reason.cdata')
    if (src.startsWith('<?', pos)) reject('structure', 'svg.reason.processingInstruction')
    if (src.startsWith('<!', pos)) reject('structure', 'svg.reason.malformed')
    if (root && !stack.length) reject('structure', 'svg.reason.malformed')
    if (src.startsWith('</', pos)) {
      const m = NAME.exec(src.slice(pos + 2)) ?? reject('structure', 'svg.reason.malformed')
      const close = /^\s*>/.exec(src.slice(pos + 2 + m[0].length)) ?? reject('structure', 'svg.reason.malformed')
      const top = stack.pop()
      if (!top || top.name !== m[0]) reject('structure', 'svg.reason.malformed')
      pos += 2 + m[0].length + close[0].length
      continue
    }
    const m = NAME.exec(src.slice(pos + 1)) ?? reject('structure', 'svg.reason.malformed')
    pos += 1 + m[0].length
    const el: El = { name: m[0], attrs: [], children: [] }
    if (++elements > SVG_LIMITS.maxElements * 2) reject('limit', 'svg.reason.elements', { max: SVG_LIMITS.maxElements })
    if (stack.length >= SVG_LIMITS.maxDepth * 2) reject('limit', 'svg.reason.depth', { max: SVG_LIMITS.maxDepth })
    let selfClosing = false
    for (;;) {
      const ws = /^\s*/.exec(src.slice(pos))![0]
      pos += ws.length
      if (src.startsWith('/>', pos)) {
        selfClosing = true
        pos += 2
        break
      }
      if (src[pos] === '>') {
        pos++
        break
      }
      if (!ws) reject('structure', 'svg.reason.malformed')
      const head = /^([A-Za-z_][A-Za-z0-9_.:-]*)\s*=\s*(["'])/.exec(src.slice(pos, pos + 200)) ?? reject('structure', 'svg.reason.malformed')
      const start = pos + head[0].length
      const end = src.indexOf(head[2], start)
      if (end < 0) reject('structure', 'svg.reason.malformed')
      if (el.attrs.some(([n]) => n === head[1])) reject('structure', 'svg.reason.malformed')
      el.attrs.push([head[1], decode(src.slice(start, end))])
      pos = end + 1
    }
    const parent = stack[stack.length - 1]
    if (parent) parent.children.push(el)
    else if (root) reject('structure', 'svg.reason.malformed')
    else root = el
    if (!selfClosing) stack.push(el)
  }
  if (!root || stack.length) reject('structure', 'svg.reason.malformed')
  if (root!.name !== 'svg') reject('structure', 'svg.reason.root')
  if (root!.attrs.find(([n]) => n === 'xmlns')?.[1] !== SVG_NS) reject('structure', 'svg.reason.namespace')
  return root!
}

function prefixOf(name: string) {
  const i = name.indexOf(':')
  return i < 0 ? undefined : name.slice(0, i)
}

function clean(el: El, removed: (c: RemovalCategory, n?: number) => void, isRoot = false) {
  // Attributes
  const out: [string, string][] = []
  let style: string | undefined
  for (const [name, value] of el.attrs) {
    const prefix = prefixOf(name)
    if (name === 'xmlns') {
      if (isRoot) out.push([name, value])
      else if (value !== SVG_NS) reject('structure', 'svg.reason.namespace')
      continue
    }
    if (prefix === 'xmlns') {
      // Namespace declarations for editor data are dropped; xlink is only accepted if unused.
      removed('namespaces')
      continue
    }
    if (prefix && EDITOR_PREFIXES.has(prefix)) {
      removed('editorAttributes')
      continue
    }
    if (prefix) {
      // xlink:href, xml:base and similar change meaning; leave them for the policy to reject.
      if (name === 'xml:space') {
        removed('editorAttributes')
        continue
      }
      out.push([name, value])
      continue
    }
    if (name.startsWith('data-') || name === 'class' || name === 'enable-background') {
      removed('editorAttributes')
      continue
    }
    if (name === 'style') {
      style = value
      continue
    }
    out.push([name, value])
  }
  if (style !== undefined) {
    let converted = 0
    for (const decl of style.split(';')) {
      if (!decl.trim()) continue
      const colon = decl.indexOf(':')
      if (colon < 0) reject('policy', 'svg.reason.style', { element: el.name, property: decl.trim().slice(0, 40) })
      const prop = decl.slice(0, colon).trim().toLowerCase()
      const value = decl.slice(colon + 1).trim()
      if (STYLE_PROPERTIES.has(prop)) {
        if (/[\\{}<>@]|\/\*|!important|url\(\s*["']?(?!#)/i.test(value)) reject('policy', 'svg.reason.style', { element: el.name, property: prop })
        const existing = out.findIndex(([n]) => n === prop)
        if (existing >= 0) out.splice(existing, 1)
        out.push([prop, value])
        converted++
      } else if (NEUTRAL_STYLE.test(prop) && (!(prop in NEUTRAL_VALUE) || NEUTRAL_VALUE[prop].test(value))) {
        removed('editorAttributes')
      } else reject('policy', 'svg.reason.style', { element: el.name, property: prop.slice(0, 40) })
    }
    if (converted) removed('stylesConverted', converted)
  }
  el.attrs = out

  // Children: drop editor elements entirely
  el.children = el.children.filter((c) => {
    if (typeof c === 'string') return true
    const prefix = prefixOf(c.name)
    if (EDITOR_ELEMENTS.has(c.name) || (prefix && EDITOR_PREFIXES.has(prefix))) {
      removed('editorMetadata')
      return false
    }
    return true
  })
  for (const c of el.children) if (typeof c !== 'string') clean(c, removed)
}

const escText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const escAttr = (s: string) => escText(s).replace(/"/g, '&quot;')

function serialise(el: El): string {
  const attrs = el.attrs.map(([n, v]) => ` ${n}="${escAttr(v)}"`).join('')
  if (!el.children.length) return `<${el.name}${attrs}/>`
  return `<${el.name}${attrs}>${el.children.map((c) => (typeof c === 'string' ? escText(c) : serialise(c))).join('')}</${el.name}>`
}
