/**
 * Static SVG policy (docs/svg.md), version svg-static-1.
 *
 * A strict, self-contained XML reader plus an explicit allowlist. It never uses the browser DOM,
 * never resolves entities beyond the five XML built-ins and character references, and never
 * fetches anything, so the same check runs in the app, in import validation and in the file
 * validator CLI. Stored drawings are checked as they are: nothing is cleaned or rewritten here.
 *
 * Failures are classified:
 * - `structure`: malformed XML, DTDs, entities, processing instructions, wrong root or namespace.
 * - `limit`: a resource limit was exceeded.
 * - `policy`: well-formed SVG that uses something the static display profile does not allow.
 * Only `policy` failures in published history may be kept by a restore quarantine.
 */

export const SVG_POLICY_VERSION = 'svg-static-1'

/** Finite, versioned limits. Each one is covered by tests (tests/unit/svg-policy.test.ts). */
export const SVG_LIMITS = {
  /** UTF-8 bytes of the stored SVG string (also the JSON Schema maxLength in characters). */
  maxBytes: 262_144,
  maxElements: 5_000,
  maxDepth: 32,
  maxAttributesPerElement: 40,
  maxAttributeLength: 65_536,
  /** Total path, points and transform numbers across the drawing. */
  maxNumbers: 100_000,
  /** Absolute value of any coordinate, length or number. */
  maxCoordinate: 1_000_000,
  /** Width and height of the viewport (user units). */
  maxDimension: 100_000,
  maxTextCharacters: 50_000,
  maxIds: 2_000,
  /** Marker instances × marker content elements (reference expansion). */
  maxExpandedElements: 50_000,
} as const

export type SvgFailureKind = 'structure' | 'limit' | 'policy'

export interface SvgFailure {
  kind: SvgFailureKind
  /** i18n code, e.g. svg.reason.element */
  code: string
  params: Record<string, string | number>
}

export type SvgCheck = { ok: true } | { ok: false; failures: SvgFailure[] }

const SVG_NS = 'http://www.w3.org/2000/svg'
const MAX_FAILURES = 10

class Stop extends Error {}

// ---------------------------------------------------------------------------------------------
// Allowlist
// ---------------------------------------------------------------------------------------------

const PRESENTATION = [
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap',
  'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'opacity',
  'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'dominant-baseline',
  'vector-effect',
]
const MARKERS = ['marker-start', 'marker-mid', 'marker-end']
const SHAPE = ['id', 'transform', ...PRESENTATION, ...MARKERS]

const ELEMENTS: Record<string, { attrs: readonly string[]; children: readonly string[]; text?: boolean }> = {
  svg: { attrs: ['xmlns', 'version', 'width', 'height', 'viewBox', 'preserveAspectRatio', 'id', ...PRESENTATION], children: ['g', 'defs', 'title', 'desc', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text'] },
  g: { attrs: SHAPE, children: ['g', 'title', 'desc', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text'] },
  defs: { attrs: ['id'], children: ['marker', 'linearGradient', 'radialGradient'] },
  title: { attrs: ['id'], children: [], text: true },
  desc: { attrs: ['id'], children: [], text: true },
  path: { attrs: ['d', 'pathLength', ...SHAPE], children: ['title', 'desc'] },
  rect: { attrs: ['x', 'y', 'width', 'height', 'rx', 'ry', ...SHAPE], children: ['title', 'desc'] },
  circle: { attrs: ['cx', 'cy', 'r', ...SHAPE], children: ['title', 'desc'] },
  ellipse: { attrs: ['cx', 'cy', 'rx', 'ry', ...SHAPE], children: ['title', 'desc'] },
  line: { attrs: ['x1', 'y1', 'x2', 'y2', ...SHAPE], children: ['title', 'desc'] },
  polyline: { attrs: ['points', ...SHAPE], children: ['title', 'desc'] },
  polygon: { attrs: ['points', ...SHAPE], children: ['title', 'desc'] },
  text: { attrs: ['x', 'y', 'dx', 'dy', 'rotate', 'id', 'transform', ...PRESENTATION], children: ['tspan', 'title', 'desc'], text: true },
  tspan: { attrs: ['x', 'y', 'dx', 'dy', 'rotate', 'id', ...PRESENTATION], children: ['tspan'], text: true },
  marker: { attrs: ['id', 'viewBox', 'refX', 'refY', 'markerWidth', 'markerHeight', 'markerUnits', 'orient', 'preserveAspectRatio', ...PRESENTATION], children: ['g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon'] },
  linearGradient: { attrs: ['id', 'x1', 'y1', 'x2', 'y2', 'gradientUnits', 'gradientTransform', 'spreadMethod'], children: ['stop'] },
  radialGradient: { attrs: ['id', 'cx', 'cy', 'r', 'fx', 'fy', 'gradientUnits', 'gradientTransform', 'spreadMethod'], children: ['stop'] },
  stop: { attrs: ['offset', 'stop-color', 'stop-opacity'], children: [] },
}

const NUM = '[+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?'
const NUMBER = new RegExp(`^${NUM}$`)
const LENGTH = new RegExp(`^(${NUM})(?:px|pt|pc|mm|cm|in|em|ex|%)?$`)
const PERCENT_OR_NUMBER = new RegExp(`^(${NUM})%?$`)
const NUMBER_TOKENS = new RegExp(NUM, 'g')
const ID = /^[A-Za-z_][A-Za-z0-9_.-]{0,63}$/
const HEX = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/
const RGB = new RegExp(`^rgba?\\(\\s*${NUM}%?\\s*(?:,\\s*${NUM}%?\\s*){2}(?:,\\s*${NUM}%?\\s*)?\\)$`)
const NAMED = /^[a-zA-Z]{3,24}$/
const URL_REF = /^url\(\s*#([A-Za-z_][A-Za-z0-9_.-]{0,63})\s*\)$/
const ENUMS: Record<string, readonly string[]> = {
  'fill-rule': ['nonzero', 'evenodd'],
  'stroke-linecap': ['butt', 'round', 'square'],
  'stroke-linejoin': ['miter', 'round', 'bevel', 'arcs', 'miter-clip'],
  'font-weight': ['normal', 'bold', 'bolder', 'lighter', '100', '200', '300', '400', '500', '600', '700', '800', '900'],
  'font-style': ['normal', 'italic', 'oblique'],
  'text-anchor': ['start', 'middle', 'end'],
  'dominant-baseline': ['auto', 'middle', 'central', 'hanging', 'alphabetic', 'ideographic', 'mathematical', 'text-top', 'text-bottom'],
  'vector-effect': ['none', 'non-scaling-stroke'],
  markerUnits: ['strokeWidth', 'userSpaceOnUse'],
  gradientUnits: ['userSpaceOnUse', 'objectBoundingBox'],
  spreadMethod: ['pad', 'reflect', 'repeat'],
  version: ['1.0', '1.1'],
}
const PRESERVE = /^(?:none|x(?:Min|Mid|Max)Y(?:Min|Mid|Max))(?:\s+(?:meet|slice))?$/
const FONT_FAMILY = /^[A-Za-z0-9 ,'"-]{1,120}$/
const TRANSFORM_ITEM = /^\s*(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^()]*)\)\s*,?/
const TRANSFORM_ARGS: Record<string, readonly number[]> = { matrix: [6], translate: [1, 2], scale: [1, 2], rotate: [1, 3], skewX: [1], skewY: [1] }
const PATH_ARGS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 }

// ---------------------------------------------------------------------------------------------
// Checker
// ---------------------------------------------------------------------------------------------

interface Node {
  name: string
  attrs: Map<string, string>
  parent?: Node
  depth: number
  insideMarker: boolean
  children: number
}

/** Validates one stored SVG string against the static profile. Never throws. */
export function checkSvg(svg: string): SvgCheck {
  const failures: SvgFailure[] = []
  const fail = (kind: SvgFailureKind, code: string, params: Record<string, string | number> = {}) => {
    failures.push({ kind, code, params })
    if (kind !== 'policy' || failures.length >= MAX_FAILURES) throw new Stop()
  }
  try {
    run(svg, fail)
  } catch (e) {
    if (!(e instanceof Stop)) failures.push({ kind: 'structure', code: 'svg.reason.malformed', params: {} })
  }
  return failures.length ? { ok: false, failures } : { ok: true }
}

/** True if every failure is a display-policy failure (eligible for restore quarantine). */
export const quarantinable = (check: SvgCheck) => !check.ok && check.failures.every((f) => f.kind === 'policy')

/** Memoised check for rendering (drawings are immutable strings). */
const cache = new Map<string, SvgCheck>()
export function checkSvgCached(svg: string): SvgCheck {
  let r = cache.get(svg)
  if (!r) {
    r = checkSvg(svg)
    if (cache.size > 200) cache.clear()
    cache.set(svg, r)
  }
  return r
}

function utf8Length(s: string) {
  let n = 0
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c < 0x80) n += 1
    else if (c < 0x800) n += 2
    else if (c >= 0xd800 && c <= 0xdbff) (n += 4), i++
    else n += 3
  }
  return n
}

function run(svg: string, fail: (kind: SvgFailureKind, code: string, params?: Record<string, string | number>) => void) {
  // Limits before parsing
  if (utf8Length(svg) > SVG_LIMITS.maxBytes) fail('limit', 'svg.reason.bytes', { max: SVG_LIMITS.maxBytes })
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/.test(svg)) fail('structure', 'svg.reason.malformed')

  let pos = 0
  let elements = 0
  let numbers = 0
  let textChars = 0
  let rootSeen = false
  let rootClosed = false
  const ids = new Map<string, string>()
  const refs: { id: string; expect: 'paint' | 'marker'; element: string }[] = []
  const markerSize = new Map<string, number>()
  let markerUses = 0
  const stack: Node[] = []

  const countNumbers = (n: number) => {
    numbers += n
    if (numbers > SVG_LIMITS.maxNumbers) fail('limit', 'svg.reason.numbers', { max: SVG_LIMITS.maxNumbers })
  }
  const policy = (code: string, params: Record<string, string | number>) => fail('policy', code, params)
  const malformed = () => fail('structure', 'svg.reason.malformed')

  const decode = (raw: string): string => {
    if (raw.includes('<')) malformed()
    return raw.replace(/&([^;\s&]{0,10});?/g, (m, body: string) => {
      if (!m.endsWith(';')) malformed()
      const named: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }
      if (body in named) return named[body]
      const num = /^#x([0-9a-fA-F]{1,6})$/.exec(body) ?? /^#([0-9]{1,7})$/.exec(body)
      if (!num) fail('structure', 'svg.reason.entity')
      const cp = parseInt(num![1], body[1] === 'x' ? 16 : 10)
      if (cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) malformed()
      return String.fromCodePoint(cp)
    })
  }

  const numberOk = (s: string) => {
    const v = Number(s)
    return Number.isFinite(v) && Math.abs(v) <= SVG_LIMITS.maxCoordinate
  }
  const numberList = (value: string, min: number, element: string, attr: string, even = false) => {
    const tokens = value.match(NUMBER_TOKENS) ?? []
    const rest = value.replace(NUMBER_TOKENS, '').replace(/[\s,]/g, '')
    if (rest || tokens.length < min || (even && tokens.length % 2) || !tokens.every(numberOk)) policy('svg.reason.value', { element, attr })
    countNumbers(tokens.length)
    return tokens.map(Number)
  }

  const checkValue = (node: Node, attr: string, value: string) => {
    const el = node.name
    const bad = () => policy('svg.reason.value', { element: el, attr })
    const length = () => {
      const m = LENGTH.exec(value.trim())
      if (!m || !numberOk(m[1])) bad()
    }
    const paint = () => {
      const v = value.trim()
      const ref = URL_REF.exec(v)
      if (ref) refs.push({ id: ref[1], expect: 'paint', element: el })
      else if (!(v === 'none' || v === 'currentColor' || v === 'transparent' || HEX.test(v) || RGB.test(v) || (NAMED.test(v) && v !== 'inherit'))) bad()
    }
    const unit = () => {
      const m = PERCENT_OR_NUMBER.exec(value.trim())
      if (!m || !numberOk(m[1])) bad()
      else {
        const n = Number(m[1]) / (value.trim().endsWith('%') ? 100 : 1)
        if (n < 0 || n > 1) bad()
      }
    }
    if (attr in ENUMS) return void (ENUMS[attr].includes(value.trim()) || bad())
    switch (attr) {
      case 'xmlns':
        if (value !== SVG_NS) fail('structure', 'svg.reason.namespace')
        return
      case 'id':
        if (!ID.test(value)) return bad()
        if (ids.has(value)) return policy('svg.reason.duplicateId', { id: value })
        ids.set(value, el)
        if (ids.size > SVG_LIMITS.maxIds) fail('limit', 'svg.reason.ids', { max: SVG_LIMITS.maxIds })
        return
      case 'fill':
      case 'stroke':
        return paint()
      case 'stop-color': {
        const v = value.trim()
        if (!(v === 'currentColor' || v === 'transparent' || HEX.test(v) || RGB.test(v) || NAMED.test(v))) bad()
        return
      }
      case 'fill-opacity':
      case 'stroke-opacity':
      case 'opacity':
      case 'stop-opacity':
      case 'offset':
        return unit()
      case 'marker-start':
      case 'marker-mid':
      case 'marker-end': {
        const v = value.trim()
        if (v === 'none') return
        const ref = URL_REF.exec(v)
        if (!ref) return bad()
        // Markers inside markers could recurse; the static profile does not allow it.
        if (node.insideMarker) return policy('svg.reason.markerNesting', {})
        refs.push({ id: ref[1], expect: 'marker', element: el })
        markerUses++
        return
      }
      case 'stroke-dasharray':
        if (value.trim() !== 'none') numberList(value, 1, el, attr)
        return
      case 'viewBox': {
        const list = numberList(value, 4, el, attr)
        const [, , w, h] = list
        if (list.length !== 4 || w <= 0 || h <= 0 || w > SVG_LIMITS.maxDimension || h > SVG_LIMITS.maxDimension) bad()
        return
      }
      case 'points':
        numberList(value, 2, el, attr, true)
        return
      case 'rotate':
        numberList(value, 1, el, attr)
        return
      case 'preserveAspectRatio':
        if (!PRESERVE.test(value.trim())) bad()
        return
      case 'orient':
        if (!['auto', 'auto-start-reverse'].includes(value.trim())) {
          const m = /^([+-]?(?:\d+\.?\d*|\.\d+))(?:deg)?$/.exec(value.trim())
          if (!m) bad()
        }
        return
      case 'font-family':
        if (!FONT_FAMILY.test(value)) bad()
        return
      case 'transform':
      case 'gradientTransform':
        return transform(value, el, attr)
      case 'd':
        return path(value, el)
      case 'width':
      case 'height': {
        length()
        const m = LENGTH.exec(value.trim())
        if (m && Number(m[1]) < 0) bad()
        if (el === 'svg' && m && Number(m[1]) > SVG_LIMITS.maxDimension) fail('limit', 'svg.reason.dimension', { max: SVG_LIMITS.maxDimension })
        return
      }
      case 'r':
      case 'rx':
      case 'ry':
      case 'stroke-width':
      case 'markerWidth':
      case 'markerHeight': {
        length()
        const m = LENGTH.exec(value.trim())
        if (m && Number(m[1]) < 0) bad()
        return
      }
      case 'stroke-miterlimit':
      case 'pathLength':
        if (!NUMBER.test(value.trim()) || !numberOk(value) || Number(value) < 0) bad()
        return
      default:
        // Coordinates and other lengths
        return length()
    }
  }

  const transform = (value: string, el: string, attr: string) => {
    let rest = value.trim()
    if (!rest) return policy('svg.reason.value', { element: el, attr })
    let count = 0
    while (rest) {
      const m = TRANSFORM_ITEM.exec(rest)
      if (!m || ++count > 32) return policy('svg.reason.value', { element: el, attr })
      const args = m[2].trim() ? numberList(m[2], 1, el, attr) : []
      if (!TRANSFORM_ARGS[m[1]].includes(args.length)) return policy('svg.reason.value', { element: el, attr })
      rest = rest.slice(m[0].length).trim()
    }
  }

  const path = (value: string, el: string) => {
    const bad = () => policy('svg.reason.value', { element: el, attr: 'd' })
    const tokens = value.match(new RegExp(`[MmLlHhVvCcSsQqTtAaZz]|${NUM}`, 'g')) ?? []
    if (value.replace(new RegExp(`[MmLlHhVvCcSsQqTtAaZz]|${NUM}`, 'g'), '').replace(/[\s,]/g, '')) return bad()
    if (!tokens.length) return
    if (!/^[Mm]$/.test(tokens[0] ?? '')) return bad()
    let i = 0
    let n = 0
    while (i < tokens.length) {
      const cmd = tokens[i++] ?? ''
      const argc = PATH_ARGS[cmd.toLowerCase()]
      if (argc === undefined) return bad()
      if (argc === 0) continue
      let groups = 0
      while (i < tokens.length && !/^[A-Za-z]$/.test(tokens[i])) {
        for (let k = 0; k < argc; k++) {
          const tok = tokens[i++]
          if (tok === undefined || /^[A-Za-z]$/.test(tok) || !numberOk(tok)) return bad()
          if (cmd.toLowerCase() === 'a' && (k === 3 || k === 4) && tok !== '0' && tok !== '1') return bad()
        }
        groups++
        n += argc
      }
      if (!groups) return bad()
    }
    countNumbers(n)
  }

  const open = (name: string, attrs: Map<string, string>, selfClosing: boolean) => {
    const parent = stack[stack.length - 1]
    if (name.includes(':')) policy('svg.reason.element', { element: name })
    if (!parent) {
      if (rootSeen) malformed()
      rootSeen = true
      if (name !== 'svg') fail('structure', 'svg.reason.root')
      if (attrs.get('xmlns') !== SVG_NS) fail('structure', 'svg.reason.namespace')
    }
    if (++elements > SVG_LIMITS.maxElements) fail('limit', 'svg.reason.elements', { max: SVG_LIMITS.maxElements })
    const depth = (parent?.depth ?? 0) + 1
    if (depth > SVG_LIMITS.maxDepth) fail('limit', 'svg.reason.depth', { max: SVG_LIMITS.maxDepth })
    const spec = ELEMENTS[name]
    if (!spec) policy('svg.reason.element', { element: name })
    else if (parent && !ELEMENTS[parent.name]?.children.includes(name)) policy('svg.reason.placement', { element: name, parent: parent.name })
    if (attrs.size > SVG_LIMITS.maxAttributesPerElement) fail('limit', 'svg.reason.attributes', { max: SVG_LIMITS.maxAttributesPerElement })
    const node: Node = { name, attrs, parent, depth, insideMarker: !!parent && (parent.insideMarker || parent.name === 'marker'), children: 0 }
    if (parent) parent.children++
    if (spec)
      for (const [attr, value] of attrs) {
        if (attr.length > 64) policy('svg.reason.attribute', { element: name, attr: attr.slice(0, 64) })
        else if (attr === 'xmlns' && parent) policy('svg.reason.attribute', { element: name, attr })
        else if (!spec.attrs.includes(attr)) policy('svg.reason.attribute', { element: name, attr })
        else checkValue(node, attr, value)
      }
    if (!selfClosing) stack.push(node)
    else if (!parent) rootClosed = true
  }

  const text = (raw: string) => {
    const parent = stack[stack.length - 1]
    const value = decode(raw)
    if (!parent) {
      if (value.trim()) malformed()
      return
    }
    if (!value.trim()) return
    if (!ELEMENTS[parent.name]?.text) return policy('svg.reason.text', { element: parent.name })
    textChars += value.length
    if (textChars > SVG_LIMITS.maxTextCharacters) fail('limit', 'svg.reason.textLength', { max: SVG_LIMITS.maxTextCharacters })
  }

  // Optional XML declaration only at the very start (after an optional BOM).
  if (svg.charCodeAt(0) === 0xfeff) pos = 1
  const decl = /^<\?xml\s+version\s*=\s*(["'])1\.[0-9]\1(?:\s+encoding\s*=\s*(["'])(?:UTF-8|utf-8)\2)?(?:\s+standalone\s*=\s*(["'])(?:yes|no)\3)?\s*\?>/.exec(svg.slice(pos))
  if (decl) pos += decl[0].length

  const NAME = /^[A-Za-z_][A-Za-z0-9_.:-]*/
  while (pos < svg.length) {
    const lt = svg.indexOf('<', pos)
    if (lt < 0) {
      text(svg.slice(pos))
      break
    }
    if (lt > pos) text(svg.slice(pos, lt))
    pos = lt
    if (rootClosed && !svg.startsWith('<!--', pos)) malformed()
    if (svg.startsWith('<!--', pos)) {
      fail('policy', 'svg.reason.comment', {})
      const end = svg.indexOf('-->', pos + 4)
      if (end < 0) malformed()
      pos = end + 3
      continue
    }
    if (svg.startsWith('<!DOCTYPE', pos) || svg.startsWith('<!ENTITY', pos)) fail('structure', 'svg.reason.doctype')
    if (svg.startsWith('<![CDATA[', pos)) fail('structure', 'svg.reason.cdata')
    if (svg.startsWith('<?', pos)) fail('structure', 'svg.reason.processingInstruction')
    if (svg.startsWith('<!', pos)) malformed()

    if (svg.startsWith('</', pos)) {
      const m = NAME.exec(svg.slice(pos + 2))
      if (!m) malformed()
      const after = svg.slice(pos + 2 + m![0].length)
      const close = /^\s*>/.exec(after)
      if (!close) malformed()
      const top = stack.pop()
      if (!top || top.name !== m![0]) malformed()
      pos += 2 + m![0].length + close![0].length
      if (!stack.length) rootClosed = true
      if (top!.name === 'marker' && top!.attrs.has('id')) markerSize.set(top!.attrs.get('id')!, top!.children + 1)
      continue
    }

    const m = NAME.exec(svg.slice(pos + 1))
    if (!m) malformed()
    const name = m![0]
    pos += 1 + name.length
    const attrs = new Map<string, string>()
    let selfClosing = false
    for (;;) {
      const ws = /^\s*/.exec(svg.slice(pos))![0]
      pos += ws.length
      if (svg.startsWith('/>', pos)) {
        selfClosing = true
        pos += 2
        break
      }
      if (svg[pos] === '>') {
        pos++
        break
      }
      if (!ws) malformed()
      const head = /^([A-Za-z_][A-Za-z0-9_.:-]*)\s*=\s*(["'])/.exec(svg.slice(pos, pos + 200))
      // Unquoted or otherwise invalid attribute syntax
      if (!head) malformed()
      const start = pos + head![0].length
      const end = svg.indexOf(head![2], start)
      if (end < 0) malformed()
      const raw = svg.slice(start, end)
      if (raw.length > SVG_LIMITS.maxAttributeLength) fail('limit', 'svg.reason.attributeLength', { max: SVG_LIMITS.maxAttributeLength })
      if (attrs.has(head![1])) malformed()
      attrs.set(head![1], decode(raw))
      pos = end + 1
    }
    open(name, attrs, selfClosing)
    if (selfClosing && name === 'marker' && attrs.has('id')) markerSize.set(attrs.get('id')!, 1)
  }
  if (!rootSeen || stack.length) malformed()

  // References: local fragments to unique IDs of the expected type
  for (const r of refs) {
    const target = ids.get(r.id)
    const okType = r.expect === 'marker' ? target === 'marker' : target === 'linearGradient' || target === 'radialGradient'
    if (!okType) policy('svg.reason.reference', { element: r.element, id: r.id })
  }
  const largestMarker = Math.max(0, ...markerSize.values())
  if (markerUses * largestMarker > SVG_LIMITS.maxExpandedElements) fail('limit', 'svg.reason.expansion', { max: SVG_LIMITS.maxExpandedElements })
}
