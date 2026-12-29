import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkSvg, decodeSvgInput, reviewSvg, SVG_INPUT_MAX_BYTES, SVG_POLICY_VERSION } from '../../src/core/svg'

const NS = 'xmlns="http://www.w3.org/2000/svg"'
const inkscape = readFileSync(join(import.meta.dirname, '..', 'fixtures', 'svg', 'ventilasjon-inkscape.svg'), 'utf8')

describe('SVG input review', () => {
  it('returns a clean drawing unchanged in meaning and valid under the policy', () => {
    const svg = `<svg ${NS} viewBox="0 0 10 10"><rect width="5" height="5" stroke-dasharray="1 1"/><text x="1" y="9">Æ &amp; Ø</text></svg>`
    const r = reviewSvg(svg)
    expect(r).toMatchObject({ status: 'clean', sanitizationVersion: SVG_POLICY_VERSION })
    if (r.status === 'clean') expect(checkSvg(r.svg).ok).toBe(true)
  })

  it('cleans an Inkscape file: removes editor data, converts styles and keeps labels and markers', () => {
    const r = reviewSvg(inkscape)
    // fill:context-stroke is not a static colour: rejected rather than guessed
    expect(r).toMatchObject({ status: 'rejected', failures: [{ code: 'svg.reason.value' }] })
    const fixed = reviewSvg(inkscape.replace('fill:context-stroke', 'fill:#000000'))
    expect(fixed.status).toBe('modified')
    if (fixed.status !== 'modified') return
    expect(fixed.removals).toMatchObject({ comments: 1, editorMetadata: 2, xmlDeclaration: 1 })
    expect(fixed.removals.stylesConverted).toBeGreaterThan(5)
    expect(fixed.svg).toContain('Aggregat 360.01')
    expect(fixed.svg).toContain('Tilluft → rom')
    expect(fixed.svg).toContain('marker-end="url(#Arrow)"')
    expect(fixed.svg).toContain('stroke-dasharray="2,1"')
    expect(fixed.svg).not.toMatch(/inkscape|sodipodi|rdf:|<!--|style=/)
    expect(checkSvg(fixed.svg).ok).toBe(true)
    // Idempotent: the approved result reviews as clean
    expect(reviewSvg(fixed.svg)).toMatchObject({ status: 'clean', svg: fixed.svg })
  })

  it.each([
    ['script', `<svg ${NS}><script>alert(1)</script></svg>`, 'svg.reason.element'],
    ['event handler', `<svg ${NS} onload="alert(1)"/>`, 'svg.reason.attribute'],
    ['foreign HTML', `<svg ${NS}><foreignObject><p>x</p></foreignObject></svg>`, 'svg.reason.element'],
    ['external image', `<svg ${NS}><image href="https://evil/x.png"/></svg>`, 'svg.reason.element'],
    ['xlink use', `<svg ${NS} xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="#a"/></svg>`, 'svg.reason.element'],
    ['stylesheet', `<svg ${NS}><style>*{fill:red}</style></svg>`, 'svg.reason.element'],
    ['unsupported style', `<svg ${NS}><rect width="1" height="1" style="filter:url(#f)"/></svg>`, 'svg.reason.style'],
    ['style with external url', `<svg ${NS}><rect width="1" height="1" style="fill:url(https://evil/#a)"/></svg>`, 'svg.reason.style'],
    ['style with expression', `<svg ${NS}><rect width="1" height="1" style="fill:red;/*x*/"/></svg>`, 'svg.reason.style'],
    ['DTD', `<!DOCTYPE svg [<!ENTITY x "y">]><svg ${NS}/>`, 'svg.reason.doctype'],
    ['custom entity', `<svg ${NS}><text>&x;</text></svg>`, 'svg.reason.entity'],
    ['HTML wrapper', `<html><body><svg ${NS}/></body></html>`, 'svg.reason.root'],
    ['missing namespace', '<svg/>', 'svg.reason.namespace'],
    ['malformed', `<svg ${NS}><g></svg>`, 'svg.reason.malformed'],
    ['invalid reference', `<svg ${NS}><rect width="1" height="1" fill="url(#none)"/></svg>`, 'svg.reason.reference'],
  ])('rejects %s before preview', (_n, svg, code) => {
    const r = reviewSvg(svg)
    expect(r.status).toBe('rejected')
    if (r.status === 'rejected') expect(r.failures.map((f) => f.code)).toContain(code)
  })

  it('rejects input above the input limit and gzip-compressed or non-UTF-8 files', () => {
    expect(reviewSvg(`<svg ${NS}><desc>${'x'.repeat(SVG_INPUT_MAX_BYTES)}</desc></svg>`)).toMatchObject({ failures: [{ code: 'svg.reason.inputBytes' }] })
    expect(decodeSvgInput(new Uint8Array([0x1f, 0x8b, 0, 0]))).toBeUndefined()
    expect(decodeSvgInput(new Uint8Array([0xff, 0xfe, 0x3c]))).toBeUndefined()
    expect(reviewSvg(undefined)).toMatchObject({ status: 'rejected', failures: [{ code: 'svg.reason.encoding' }] })
  })

  it('rejects output above the stored limit even when the input is allowed', () => {
    const big = `<svg ${NS}><desc>${'x'.repeat(300_000)}</desc></svg>`
    expect(reviewSvg(big)).toMatchObject({ status: 'rejected', failures: [{ code: 'svg.reason.bytes' }] })
  })

  it('pasted text and file bytes give the same result', () => {
    const fixed = inkscape.replace('fill:context-stroke', 'fill:#000000')
    expect(reviewSvg(decodeSvgInput(new TextEncoder().encode(fixed)))).toEqual(reviewSvg(fixed))
  })
})
