import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { ajvValidator } from '../../src/core/validation/ajvValidator'
import { validateDomain } from '../../src/core/validation/validateDomain'
import { createFileValidator } from '../../scripts/validate-files'
import { planImport } from '../../src/import-export/importJson'

const root = join(import.meta.dirname, '..', '..')
const fx = join(root, 'tests', 'fixtures')
const read = (p: string) => JSON.parse(readFileSync(join(fx, p), 'utf8'))
const expectedPaths: Record<string, string> = read('invalid-expected.json')
const validator = await createFileValidator()

it('browser and CLI reject a falsely labelled legacy document before conversion can make it valid', () => {
  const doc = read('legacy-1.0/backup-minimal.json')
  doc.projects = []
  const browser = planImport(JSON.stringify(doc), { validator: ajvValidator })
  expect(browser.ok).toBe(false)
  expect(browser.result).toBeUndefined()
  expect(browser.issues).toContainEqual(expect.objectContaining({ path: '/projects', severity: 'error' }))
  expect(validator.file(doc).map(i => [i.path, i.code])).toEqual(browser.issues.map(i => [i.path, i.code]))
})

describe('validate-files gives the same schema result as the app validator', () => {
  for (const dir of ['valid', 'invalid']) {
    for (const f of readdirSync(join(fx, dir))) {
      it(`${dir}/${f}`, () => {
        const app = ajvValidator.validateDocument(read(`${dir}/${f}`))
        const cli = validator.schema(read(`${dir}/${f}`))
        expect(cli.length === 0).toBe(app.valid)
        expect(cli.map((i) => [i.path, i.code])).toEqual(app.issues.map((i) => [i.path, i.code]))
        for (const i of cli) expect(i.message).not.toBe('')
      })
    }
  }
})

describe('validate-files runs domain checks on backup and sharing files', () => {
  it('valid fixtures have no errors', () => {
    for (const f of readdirSync(join(fx, 'valid'))) {
      expect(validator.file(read(`valid/${f}`)).filter((i) => i.severity === 'error'), f).toEqual([])
    }
  })

  it('invalid fixtures fail at the expected JSON Pointer', () => {
    for (const f of readdirSync(join(fx, 'invalid'))) {
      const paths = validator.file(read(`invalid/${f}`)).map((i) => i.path)
      expect(paths.some((p) => p.startsWith(expectedPaths[f])), `${f}: ${paths.join(', ')}`).toBe(true)
    }
  })

  it('reports the same domain issues as validateDomain', () => {
    const doc = read('valid/backup-full.json')
    doc.requirements[1].code = doc.requirements[0].code
    const issues = validator.file(doc)
    const { schemaVersion: _s, header: _h, ...data } = doc
    expect(issues.map((i) => [i.path, i.code, i.severity])).toEqual(validateDomain(data).map((i) => [i.path, i.code, i.severity]))
    expect(issues.some((i) => i.code === 'domain.duplicateCode' && i.severity === 'error')).toBe(true)
    expect(issues.find((i) => i.code === 'domain.duplicateCode')!.message).toContain(doc.requirements[0].code)
  })

  it('does not run domain checks when the schema fails', () => {
    const doc = read('valid/backup-full.json')
    doc.requirements[1].code = doc.requirements[0].code
    doc.requirements[0].color = 'red'
    expect(validator.file(doc).every((i) => i.code.startsWith('schema.'))).toBe(true)
  })
})

describe('validate-files CLI', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'validate-files-'))
  afterAll(() => rmSync(tmp, { recursive: true, force: true }))
  const run = (...args: string[]) => {
    try {
      const stdout = execFileSync(process.execPath, ['--import', 'tsx', join(root, 'scripts', 'validate-files.ts'), ...args], {
        cwd: root,
        env: { ...process.env, INIT_CWD: root, GITHUB_ACTIONS: 'true' },
        encoding: 'utf8',
      })
      return { code: 0, stdout }
    } catch (e) {
      const err = e as { status: number; stdout: string }
      return { code: err.status, stdout: err.stdout }
    }
  }

  it('exits 0 for valid files', () => {
    const r = run('tests/fixtures/valid')
    expect(r.code).toBe(0)
    expect(r.stdout).toContain('6/6 file(s) valid')
  })

  it('exits 1 for a domain error and prints a JSON Pointer and annotation', () => {
    const doc = read('valid/backup-full.json')
    doc.requirements[1].code = doc.requirements[0].code
    const file = join(tmp, 'duplicate-code.json')
    writeFileSync(file, JSON.stringify(doc))
    const r = run(file)
    expect(r.code).toBe(1)
    expect(r.stdout).toMatch(/\/requirements\/1\/code\s+domain\.duplicateCode/)
    expect(r.stdout).toContain('::error file=')
  })

  it('exits 1 for invalid fixtures', () => {
    const r = run('tests/fixtures/invalid/bad-code.json')
    expect(r.code).toBe(1)
    expect(r.stdout).toContain('/requirements/0/code  schema.pattern')
  })
})

it('refuses per-subject, package and manifest files from the former ZIP export, like the browser import', () => {
  for (const fileType of ['subject', 'package', 'manifest']) {
    const doc = read('valid/backup-full.json')
    doc.header.fileType = fileType
    expect(planImport(JSON.stringify(doc), { validator: ajvValidator }).issues).toContainEqual(expect.objectContaining({ code: 'import.unsupportedFileType' }))
  }
})
