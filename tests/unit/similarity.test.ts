import { describe, expect, it } from 'vitest'
import { applyChangeSet } from '../../src/core/changeset'
import type { LibraryData } from '../../src/core/models'
import { createRequirement, findDuplicates, similarTo, words } from '../../src/modules/requirements'
import { context } from '../../src/modules/requirements/types'
import { libraryFrom } from './helpers/fixtures'

function withDrafts(texts: string[]): { data: LibraryData; ids: string[] } {
  let data = libraryFrom('valid/backup-large.json')
  const area = data.categories.find(c => c.subjectPrefix)!.id
  const ids: string[] = []
  for (const text of texts) {
    const r = createRequirement(data, { title: text.split(' ').slice(0, 3).join(' '), text, obligation: 'shall', primarySubjectAreaId: area }, context({ author: { name: 'T', title: 'T' } }))
    if (!r.ok) throw new Error('setup')
    data = applyChangeSet(data, r.changes)
    ids.push(r.requirementId)
  }
  return { data, ids }
}

describe('similarity', () => {
  it('drops punctuation, case and function words', () => {
    expect(words('Alle kontrollere SKAL synkronisere klokken mot NTP-tjener.')).toEqual(['alle', 'kontrollere', 'synkronisere', 'klokken', 'mot', 'ntp', 'tjener'])
  })
  it('finds a reworded duplicate across sources and ignores unrelated text', () => {
    const { data, ids } = withDrafts([
      'Alle kontrollere skal synkronisere klokken mot en felles NTP-tjener i anlegget.',
      'Alle kontrollere skal synkronisere klokken mot felles NTP-tjener for anlegget.',
      'Brannspjeld skal kunne testes fra sentralt driftskontrollanlegg uten stige.',
    ])
    const pairs = findDuplicates(data)
    const key = (p: { a: string; b: string }) => [p.a, p.b].sort().join()
    expect(pairs.map(key)).toContain([ids[0], ids[1]].sort().join())
    expect(pairs.some(p => [p.a, p.b].includes(ids[2]))).toBe(false)
    expect(similarTo(data, ids[0])[0].b).toBe(ids[1])
  })
  it('handles 1,200 requirements quickly', () => {
    const texts = Array.from({ length: 1200 }, (_, i) => `Krav nummer ${i} om ventil ${i % 97} sone ${i % 13} og pumpe ${i % 31} med alarm ${i}`)
    const { data } = withDrafts(texts)
    const t0 = performance.now()
    findDuplicates(data)
    expect(performance.now() - t0).toBeLessThan(3000)
  })
})
