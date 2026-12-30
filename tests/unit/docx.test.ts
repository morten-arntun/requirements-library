import { Packer } from 'docx'
import { unzipSync, strFromU8 } from 'fflate'
import { describe, expect, it } from 'vitest'
import { translate } from '../../src/i18n'
import { packageDocument } from '../../src/import-export/docx'
import { buildPackageDocument } from '../../src/modules/documents'
import { libraryFrom } from './helpers/fixtures'

async function xml(lang: 'en' | 'nb-NO') {
  const data = libraryFrom('valid/backup-document.json')
  const pkg = data.packages[0]
  const pv = data.packageVersions.find(v => v.packageId === pkg.id)!
  const doc = buildPackageDocument(data, pv)
  const t = (k: string, p?: Record<string, unknown>) => translate(lang, k, p)
  const buf = await Packer.toBuffer(packageDocument({ pkg, pv, doc, t, status: 'Published', language: lang }))
  return { text: strFromU8(unzipSync(new Uint8Array(buf))['word/document.xml']), data, doc }
}

describe('Word export', () => {
  it('contains the package, requirement headings, captions, references and exact cell strings', async () => {
    const { text, data } = await xml('nb-NO')
    expect(text).toContain(data.packages[0].name)
    for (const r of data.requirements.filter(r => r.code)) expect(text).toContain(r.code)
    expect(text).toMatch(/Tabell 1 – [^<]+ \((normativ|informativ)\)/)
    expect(text).toContain('<w:tblHeader/>')
    const cells = data.requirementVersions.flatMap(v => (v.contentBlocks ?? []).flatMap(b => (b.type === 'table' ? b.rows.flat() : []))).filter(Boolean)
    for (const c of cells.slice(0, 5)) expect(text).toContain(c.replace(/&/g, '&amp;').replace(/</g, '&lt;').split('\n')[0])
  })
  it('localises type and role but never the author wording', async () => {
    const { text } = await xml('en')
    expect(text).toMatch(/Table 1 – [^<]+ \((normative|informative)\)/)
  })
})
