/**
 * The app version is written into every export (header.generator.version), so the committed
 * fixtures follow package.json. After `changeset version`, `npm run release:version` runs this
 * file with UPDATE_FIXTURES=1 to rewrite them; in normal runs it only checks that they match.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { GENERATOR } from '../../src/core/models'
import { exportProjectFile } from '../../src/import-export/projectFile'
import { libraryFrom } from './helpers/fixtures'
import { BASELINE_1, PROJECT, withProject } from './helpers/projects'

const root = join(import.meta.dirname, '..', 'fixtures')
const update = process.env.UPDATE_FIXTURES === '1'
const pattern = /("generator": \{\s*"name": "requirements-library",\s*"version": ")[^"]+(")/

describe('fixtures carry the current app version', () => {
  const dir = join(root, 'valid')
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    it(f, () => {
      const p = join(dir, f)
      const text = readFileSync(p, 'utf8')
      const next = text.replace(pattern, `$1${GENERATOR.version}$2`)
      if (update && next !== text) writeFileSync(p, next)
      else expect(next).toBe(text)
    })
  }
  it('project/P-2027-baseline-1.json', async () => {
    const p = join(root, 'project', 'P-2027-baseline-1.json')
    const next = await exportProjectFile(withProject(libraryFrom('valid/backup-large.json')), PROJECT, BASELINE_1, { createdAt: '2026-11-03T09:00:00Z' })
    if (update) writeFileSync(p, next)
    else expect(next).toBe(readFileSync(p, 'utf8'))
  })
})
