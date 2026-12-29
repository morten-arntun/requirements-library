import { describe, expect, it } from 'vitest'
import { checkSvg, quarantinable, SVG_LIMITS } from '../../src/core/svg'

const NS = 'xmlns="http://www.w3.org/2000/svg"'
const wrap = (body: string, attrs = 'viewBox="0 0 100 50"') => `<svg ${NS} ${attrs}>${body}</svg>`
const codes = (svg: string) => {
  const r = checkSvg(svg)
  return r.ok ? [] : r.failures.map((f) => f.code)
}
const kind = (svg: string) => {
  const r = checkSvg(svg)
  return r.ok ? 'clean' : r.failures[0].kind
}

describe('static SVG profile: accepted drawings', () => {
  it('accepts a typical engineering sketch with labels, markers, dashes and gradients', () => {
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg ${NS} version="1.1" width="400" height="200" viewBox="0 0 400 200">
  <title>Luftstrøm</title><desc>Prinsipp &amp; flyt</desc>
  <defs>
    <marker id="arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#333"/>
    </marker>
    <linearGradient id="g1" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#cfe"/><stop offset="1" stop-color="rgb(0, 80, 160)" stop-opacity="0.5"/></linearGradient>
  </defs>
  <g transform="translate(10,10) scale(2)" stroke="black" stroke-width="1.5">
    <rect x="0" y="0" width="80" height="40" rx="4" fill="url(#g1)"/>
    <line x1="0" y1="60" x2="150" y2="60" stroke-dasharray="4 2" marker-end="url(#arrow)"/>
    <polyline points="0,70 20,80 40,70" fill="none"/>
    <circle cx="10" cy="10" r="3"/><ellipse cx="30" cy="10" rx="5" ry="3"/>
    <path d="M10 10h20v20H10Z m 5 5 a 2 2 0 0 1 4 0 c 1 1 2 2 3 3 Q 1 2 3 4 T 5 6 S 1 2 3 4"/>
  </g>
  <text x="200" y="190" font-family="Arial, sans-serif" font-size="12" text-anchor="middle">TT-01 <tspan font-weight="bold">22 °C</tspan> &#x2192; &#8364;</text>
</svg>`
    expect(checkSvg(svg)).toEqual({ ok: true })
  })
})

describe('static SVG profile: structure failures are never quarantinable', () => {
  it.each([
    ['DTD', `<!DOCTYPE svg [<!ENTITY x "y">]>${wrap('')}`, 'svg.reason.doctype'],
    ['external entity', `<!DOCTYPE svg SYSTEM "http://x/y.dtd">${wrap('')}`, 'svg.reason.doctype'],
    ['custom entity', wrap('<text>&xxe;</text>'), 'svg.reason.entity'],
    ['processing instruction', `<?xml-stylesheet href="x.css"?>${wrap('')}`, 'svg.reason.processingInstruction'],
    ['CDATA', wrap('<text><![CDATA[x]]></text>'), 'svg.reason.cdata'],
    ['wrong root', `<html ${NS}></html>`, 'svg.reason.root'],
    ['missing namespace', '<svg viewBox="0 0 1 1"></svg>', 'svg.reason.namespace'],
    ['wrong namespace', '<svg xmlns="http://www.w3.org/1999/xhtml"></svg>', 'svg.reason.namespace'],
    ['two roots', wrap('') + wrap(''), 'svg.reason.malformed'],
    ['unclosed', `<svg ${NS}><g>`, 'svg.reason.malformed'],
    ['mismatched', `<svg ${NS}><g></svg>`, 'svg.reason.malformed'],
    ['unquoted attribute', `<svg ${NS} width=10></svg>`, 'svg.reason.malformed'],
    ['duplicate attribute', `<svg ${NS} width="1" width="2"></svg>`, 'svg.reason.malformed'],
    ['bare ampersand', wrap('<text>a & b</text>'), 'svg.reason.malformed'],
    ['control character', wrap('<text>\u0001</text>'), 'svg.reason.malformed'],
    ['text before root', 'x' + wrap(''), 'svg.reason.malformed'],
    ['empty', '', 'svg.reason.malformed'],
  ])('%s', (_name, svg, code) => {
    const r = checkSvg(svg)
    expect(r.ok).toBe(false)
    expect(codes(svg)).toContain(code)
    expect(quarantinable(r)).toBe(false)
  })
})

describe('static SVG profile: active and external content is rejected', () => {
  it.each([
    ['script element', wrap('<script>alert(1)</script>'), 'svg.reason.element'],
    ['event handler', wrap('<rect width="1" height="1" onclick="alert(1)"/>'), 'svg.reason.attribute'],
    ['onload on root', `<svg ${NS} onload="alert(1)"></svg>`, 'svg.reason.attribute'],
    ['foreignObject', wrap('<foreignObject><div/></foreignObject>'), 'svg.reason.element'],
    ['animation', wrap('<rect width="1" height="1"><animate attributeName="x"/></rect>'), 'svg.reason.element'],
    ['set', wrap('<set attributeName="x" to="1"/>'), 'svg.reason.element'],
    ['stylesheet', wrap('<style>rect{fill:red}</style>'), 'svg.reason.element'],
    ['inline CSS', wrap('<rect width="1" height="1" style="fill:red"/>'), 'svg.reason.attribute'],
    ['class', wrap('<rect width="1" height="1" class="a"/>'), 'svg.reason.attribute'],
    ['image', wrap('<image href="http://evil/x.png"/>'), 'svg.reason.element'],
    ['data URL image', wrap('<image href="data:image/png;base64,AAAA"/>'), 'svg.reason.element'],
    ['use', wrap('<use href="#a"/>'), 'svg.reason.element'],
    ['link', wrap('<a href="https://evil"><text>x</text></a>'), 'svg.reason.element'],
    ['xlink attribute', wrap('<rect width="1" height="1" xlink:href="#a"/>'), 'svg.reason.attribute'],
    ['external paint', wrap('<rect width="1" height="1" fill="url(https://evil/#a)"/>'), 'svg.reason.value'],
    ['data URL paint', wrap('<rect width="1" height="1" fill="url(data:image/svg+xml,x)"/>'), 'svg.reason.value'],
    ['filter', wrap('<defs><filter id="f"/></defs>'), 'svg.reason.element'],
    ['font', wrap('<defs><font id="f"/></defs>'), 'svg.reason.element'],
    ['gradient outside defs', wrap('<linearGradient id="g"/>'), 'svg.reason.placement'],
    ['metadata', wrap('<metadata><x/></metadata>'), 'svg.reason.element'],
    ['comment', wrap('<!-- editor --><g/>'), 'svg.reason.comment'],
    ['namespaced element', wrap('<inkscape:grid/>'), 'svg.reason.element'],
    ['missing reference', wrap('<rect width="1" height="1" fill="url(#nope)"/>'), 'svg.reason.reference'],
    ['wrong reference type', wrap('<defs><marker id="m"/></defs><rect width="1" height="1" fill="url(#m)"/>'), 'svg.reason.reference'],
    ['duplicate id', wrap('<g id="a"/><g id="a"/>'), 'svg.reason.duplicateId'],
    ['marker in marker', wrap('<defs><marker id="m"><path d="M0 0" marker-end="url(#m)"/></marker></defs>'), 'svg.reason.markerNesting'],
    ['bad path', wrap('<path d="M0 0 X 1"/>'), 'svg.reason.value'],
    ['path not starting with move', wrap('<path d="L 1 1"/>'), 'svg.reason.value'],
    ['bad arc flag', wrap('<path d="M0 0 A 1 1 0 2 0 1 1"/>'), 'svg.reason.value'],
    ['bad transform', wrap('<g transform="evil(1)"/>'), 'svg.reason.value'],
    ['transform with wrong arity', wrap('<g transform="matrix(1 2)"/>'), 'svg.reason.value'],
    ['infinite coordinate', wrap('<rect x="1e400" width="1" height="1"/>'), 'svg.reason.value'],
    ['negative width', wrap('<rect width="-1" height="1"/>'), 'svg.reason.value'],
    ['text in group', wrap('<g>loose text</g>'), 'svg.reason.text'],
    ['expression font', wrap('<text font-family="x;url(a)">a</text>'), 'svg.reason.value'],
  ])('%s', (_name, svg, code) => {
    expect(codes(svg)).toContain(code)
    expect(kind(svg)).toBe('policy')
  })
})

describe('static SVG profile: limits', () => {
  it('rejects input over the byte limit before parsing', () => {
    const svg = wrap('<desc>' + 'x'.repeat(SVG_LIMITS.maxBytes) + '</desc>')
    expect(codes(svg)).toEqual(['svg.reason.bytes'])
  })
  it('counts multi-byte characters as UTF-8 bytes', () => {
    const svg = wrap('<desc>' + 'ø'.repeat(SVG_LIMITS.maxBytes / 2) + '</desc>')
    expect(codes(svg)).toEqual(['svg.reason.bytes'])
  })
  it('rejects too many elements', () => {
    expect(codes(wrap('<g/>'.repeat(SVG_LIMITS.maxElements)))).toContain('svg.reason.elements')
  })
  it('rejects deep nesting', () => {
    const n = SVG_LIMITS.maxDepth
    expect(codes(wrap('<g>'.repeat(n) + '</g>'.repeat(n)))).toContain('svg.reason.depth')
    expect(checkSvg(wrap('<g>'.repeat(n - 2) + '</g>'.repeat(n - 2))).ok).toBe(true)
  })
  it('rejects too many path numbers in total', () => {
    const d = 'M0 0L' + ' 1 1'.repeat(SVG_LIMITS.maxNumbers / 8)
    expect(codes(wrap(`<path d="${d}"/>`.repeat(5)))).toContain('svg.reason.numbers')
    expect(checkSvg(wrap(`<path d="${d}"/>`.repeat(3))).ok).toBe(true)
  })
  it('rejects an overlong attribute', () => {
    expect(codes(wrap(`<path d="M0 0${' '.repeat(SVG_LIMITS.maxAttributeLength)}"/>`))).toContain('svg.reason.attributeLength')
  })
  it('rejects a huge viewport', () => {
    expect(codes(`<svg ${NS} width="${SVG_LIMITS.maxDimension + 1}" height="1"></svg>`)).toContain('svg.reason.dimension')
    expect(codes(`<svg ${NS} viewBox="0 0 ${SVG_LIMITS.maxDimension + 1} 1"></svg>`)).toContain('svg.reason.value')
  })
  it('rejects coordinates beyond the coordinate range', () => {
    expect(codes(wrap(`<rect x="${SVG_LIMITS.maxCoordinate + 1}" width="1" height="1"/>`))).toContain('svg.reason.value')
  })
  it('rejects excessive marker expansion', () => {
    const marker = '<defs><marker id="m">' + '<path d="M0 0"/>'.repeat(100) + '</marker></defs>'
    const uses = '<path d="M0 0" marker-mid="url(#m)"/>'.repeat(Math.ceil(SVG_LIMITS.maxExpandedElements / 100) + 1)
    expect(codes(wrap(marker + uses))).toContain('svg.reason.expansion')
  })
  it('rejects too much text', () => {
    const svg = wrap('<text>' + 'a'.repeat(SVG_LIMITS.maxTextCharacters + 1) + '</text>')
    expect(codes(svg)).toContain('svg.reason.textLength')
  })
  it('limit failures are not quarantinable', () => {
    expect(quarantinable(checkSvg(wrap('<g/>'.repeat(SVG_LIMITS.maxElements))))).toBe(false)
  })
})

describe('static SVG profile: robustness', () => {
  it('never throws on random mutations of a valid drawing', () => {
    const seed = wrap('<g id="a" transform="rotate(45 5 5)"><path d="M0 0 L 10 10" stroke="url(#g)"/></g><defs><linearGradient id="g"><stop offset="0"/></linearGradient></defs>')
    let state = 42
    const rand = (n: number) => ((state = (state * 1103515245 + 12345) % 2 ** 31) % n)
    const junk = ['<', '>', '"', "'", '&', '&#0;', '<!--', ']]>', '<?', '<!DOCTYPE', 'url(http://x)', 'on', '\u0000', '/', '=']
    for (let i = 0; i < 2000; i++) {
      const at = rand(seed.length)
      const s = seed.slice(0, at) + junk[rand(junk.length)] + seed.slice(at + rand(3))
      expect(() => checkSvg(s)).not.toThrow()
    }
  })
})
