/**
 * Validate exchange JSON files (backup, sharing, subject, package, manifest)
 * against schemas/document.schema.json.
 *
 *   npm run validate:files -- <paths or globs...>
 *
 * Relative paths and globs are resolved against the directory npm was started
 * from. Prints one line per error with a JSON Pointer to the failing value and
 * exits with code 1 if any file fails. In GitHub Actions, errors are also
 * emitted as workflow annotations.
 *
 * Domain checks (cross-file references etc.) are not run yet; they will be
 * added from src/core/validation/ later.
 */
import { existsSync, globSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { isAbsolute, join, relative, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ErrorObject } from 'ajv'
import { createAjv } from './ajv.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const schemaDir = join(root, 'schemas')
const DOCUMENT_ID = 'https://reqlib.invalid/schemas/1.0/document.schema.json'

export interface FileIssue {
  path: string
  code: string
  message: string
  params: Record<string, unknown>
}

/** Same filtering and JSON Pointer mapping as src/core/validation/ajvValidator.ts. */
const NOISE = new Set(['if', 'oneOf', 'anyOf', 'allOf'])

function toIssue(e: ErrorObject): FileIssue {
  const params = { ...e.params } as Record<string, unknown>
  let path = e.instancePath || ''
  if (e.keyword === 'required') path += '/' + String(params.missingProperty)
  if (e.keyword === 'unevaluatedProperties') path += '/' + String(params.unevaluatedProperty)
  return { path: path || '/', code: 'schema.' + e.keyword, message: e.message ?? '', params }
}

export function createDocumentValidator() {
  const ajv = createAjv()
  for (const f of readdirSync(schemaDir).filter((f) => f.endsWith('.schema.json')).sort()) {
    ajv.addSchema(JSON.parse(readFileSync(join(schemaDir, f), 'utf8')))
  }
  const validate = ajv.getSchema(DOCUMENT_ID)
  if (!validate) throw new Error('document.schema.json not found in ' + schemaDir)

  return (data: unknown): FileIssue[] => {
    if (validate(data)) return []
    const seen = new Set<string>()
    return ((validate.errors ?? []) as ErrorObject[])
      .filter((e) => !NOISE.has(e.keyword))
      .map(toIssue)
      .filter((i) => {
        const k = i.path + '|' + i.code
        if (seen.has(k)) return false
        seen.add(k)
        return true
      })
  }
}

function expand(args: string[], base: string): string[] {
  const out = new Set<string>()
  for (const arg of args) {
    const abs = isAbsolute(arg) ? arg : resolve(base, arg)
    if (existsSync(abs)) {
      if (statSync(abs).isDirectory()) {
        for (const f of globSync('**/*.json', { cwd: abs })) out.add(join(abs, f))
      } else out.add(abs)
      continue
    }
    const matches = globSync(arg, { cwd: base }).map((f) => resolve(base, f))
    if (matches.length === 0) {
      console.error(`validate-files: no files match ${arg}`)
      process.exitCode = 1
    }
    for (const m of matches) if (statSync(m).isFile()) out.add(m)
  }
  return [...out].sort()
}

function main() {
  const args = process.argv.slice(2).filter((a) => a !== '--')
  if (args.length === 0) {
    console.error('usage: npm run validate:files -- <paths or globs...>')
    process.exit(2)
  }
  const base = process.env.INIT_CWD ?? process.cwd()
  const files = expand(args, base)
  const validate = createDocumentValidator()
  const gha = process.env.GITHUB_ACTIONS === 'true'
  let failed = 0

  for (const file of files) {
    const shown = relative(base, file) || file
    let issues: FileIssue[]
    let fileType = '?'
    try {
      const data = JSON.parse(readFileSync(file, 'utf8'))
      fileType = String(data?.header?.fileType ?? '?')
      issues = validate(data)
    } catch (err) {
      issues = [{ path: '/', code: 'file.unreadable', message: (err as Error).message, params: {} }]
    }
    if (issues.length === 0) {
      console.log(`ok    ${shown} (${fileType})`)
      continue
    }
    failed++
    console.log(`FAIL  ${shown} (${fileType})`)
    for (const i of issues) {
      console.log(`      ${i.path}  ${i.code}: ${i.message}`)
      if (gha) console.log(`::error file=${shown},title=${i.code}::${i.path} ${i.message}`)
    }
  }

  console.log(`\n${files.length - failed}/${files.length} file(s) valid`)
  if (failed > 0 || files.length === 0) process.exitCode = 1
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
