/**
 * Validate exchange JSON files (backup, sharing, subject, package, project, manifest).
 * Older formats are validated both before and after each migration, as on import.
 *
 *   npm run validate:files -- <paths or globs...>
 *
 * 1. JSON Schema (schemas/document.schema.json) with the app's own precompiled
 *    validator (src/core/validation/ajvValidator.ts), so results are identical
 *    to the app, including JSON Pointer paths.
 * 2. For complete files (`backup`, `sharing`): all domain checks from
 *    src/core/validation/validateDomain.ts (references, history, limits).
 *    Domain warnings are printed but do not fail the file.
 *
 * Relative paths and globs are resolved against the directory npm was started
 * from. Prints one line per issue with a JSON Pointer and exits with code 1 if
 * any file fails. In GitHub Actions, issues are also emitted as annotations.
 *
 * The app code needs generated files (validators, types, config). They are
 * (re)generated with scripts/generate.ts when missing or older than their inputs.
 */
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync, globSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

export interface FileIssue {
  path: string
  code: string
  message: string
  params: Record<string, unknown>
  severity: 'error' | 'warning'
}

/** File types that contain a complete library, so domain checks can run on the single file. */
export const DOMAIN_CHECKED_FILE_TYPES = ['backup', 'sharing']

const GENERATED = ['src/core/validation/generated/validators.js', 'src/core/models/generated.ts', 'src/config.generated.ts']

function generatorInputs(): string[] {
  const schemas = readdirSync(join(root, 'schemas'), { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.json'))
    .map((f) => join('schemas', f))
  return [...schemas, 'config.md', 'scripts/generate.ts', 'scripts/ajv.ts']
}

/** Run scripts/generate.ts if a generated file is missing or older than schemas/config. */
export function ensureGenerated(): void {
  const mtime = (p: string) => statSync(join(root, p)).mtimeMs
  const missing = GENERATED.some((p) => !existsSync(join(root, p)))
  const newestInput = Math.max(...generatorInputs().map(mtime))
  if (!missing && Math.min(...GENERATED.map(mtime)) >= newestInput) return
  execFileSync(process.execPath, ['--import', 'tsx', join(root, 'scripts', 'generate.ts')], {
    cwd: root,
    stdio: ['ignore', 'ignore', 'inherit'],
  })
}

type Data = Record<string, unknown>

/**
 * Create the validator. Async because the app modules are imported only after
 * the generated files exist.
 */
export async function createFileValidator() {
  ensureGenerated()
  const load = <T>(p: string): Promise<T> => import(pathToFileURL(join(root, p)).href)
  // The precompiled Ajv code calls require() for runtime helpers (ajv-formats,
  // ajv/dist/runtime/*). Vite bundles these for the browser; in Node ESM there
  // is no require, so provide one while the module is evaluated.
  const g = globalThis as { require?: unknown }
  const hadRequire = 'require' in g
  if (!hadRequire) g.require = createRequire(join(root, 'src/core/validation/generated/validators.js'))
  try {
    await load('src/core/validation/generated/validators.js')
  } finally {
    if (!hadRequire) delete g.require
  }
  const [{ ajvValidator }, { validateDomain }, { issueMessageKey }, { translate }, { config }, { migrateDocument }] = await Promise.all([
    load<typeof import('../src/core/validation/ajvValidator')>('src/core/validation/ajvValidator.ts'),
    load<typeof import('../src/core/validation/validateDomain')>('src/core/validation/validateDomain.ts'),
    load<typeof import('../src/core/validation/issues')>('src/core/validation/issues.ts'),
    load<typeof import('../src/i18n')>('src/i18n/index.ts'),
    load<typeof import('../src/config.generated')>('src/config.generated.ts'),
    load<typeof import('../src/import-export/migrate')>('src/import-export/migrate.ts'),
  ])

  type AppIssue = { path: string; code: string; params: Record<string, unknown>; severity: 'error' | 'warning' }
  const toFileIssue = (i: AppIssue): FileIssue => ({
    path: i.path,
    code: i.code,
    params: i.params,
    severity: i.severity,
    message: translate('en', issueMessageKey(i.code), messageParams(i)),
  })

  /** JSON Schema only (same as ajvValidator in the app). */
  const schema = (data: unknown): FileIssue[] => ajvValidator.validateDocument(data).issues.map(toFileIssue)

  /** Identical source, transition and target checks to the browser import. */
  const file = (input: unknown): FileIssue[] => {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return schema(input)
    const m = migrateDocument(input as Data, ajvValidator, config.maxImportObjects)
    if (!m.ok) return m.issues.map(toFileIssue)
    const data = m.document
    const issues: FileIssue[] = []
    if (m.from) issues.push(toFileIssue({ path: '/schemaVersion', code: 'import.migrated',
      params: { from: m.from, to: data.schemaVersion }, severity: 'warning' }))
    const fileType = String(((data as Data).header as Data | undefined)?.fileType ?? '')
    if (!DOMAIN_CHECKED_FILE_TYPES.includes(fileType)) return issues
    return [...issues, ...validateDomain(data as never, config).map(toFileIssue)]
  }

  /** Per-subject set from a manifest path: files next to it, checksums, then full domain checks on the combination. */
  const set = async (manifestFile: string): Promise<FileIssue[]> => {
    const { combineSubjectSet } = await load<typeof import('../src/import-export/subjectSet')>('src/import-export/subjectSet.ts')
    const dir = dirname(manifestFile)
    const files = new Map<string, string>()
    for (const f of readdirSync(dir, { recursive: true, encoding: 'utf8' })) if (f.endsWith('.json')) files.set(f.split('\\').join('/'), readFileSync(join(dir, f), 'utf8'))
    const r = await combineSubjectSet(files)
    if (!r.ok) return r.issues.map((i) => ({ path: '/' + i.path, code: i.code, params: { path: i.path }, severity: 'error' as const, message: translate('en', i.code, { path: i.path }) }))
    return file(r.document)
  }

  return { schema, file, set }
}

/** Ajv reports `missingProperty`; the message templates use `{property}`. */
function messageParams(i: { path: string; params: Record<string, unknown> }) {
  const p = { ...i.params }
  if (p.property === undefined) p.property = p.missingProperty ?? i.path.split('/').pop() ?? ''
  return p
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

async function main() {
  const args = process.argv.slice(2).filter((a) => a !== '--')
  if (args.length === 0) {
    console.error('usage: npm run validate:files -- <paths or globs...>')
    process.exit(2)
  }
  const base = process.env.INIT_CWD ?? process.cwd()
  const files = expand(args, base)
  const validator = await createFileValidator()
  const gha = process.env.GITHUB_ACTIONS === 'true'
  let failed = 0

  for (const file of files) {
    const shown = relative(base, file) || file
    let issues: FileIssue[]
    let fileType = '?'
    try {
      const data = JSON.parse(readFileSync(file, 'utf8'))
      fileType = String(data?.header?.fileType ?? '?')
      issues = validator.file(data)
    } catch (err) {
      issues = [{ path: '/', code: 'file.unreadable', message: (err as Error).message, params: {}, severity: 'error' }]
    }
    const errors = issues.filter((i) => i.severity === 'error')
    const warnings = issues.filter((i) => i.severity === 'warning')
    if (errors.length) failed++
    console.log(`${errors.length ? 'FAIL' : 'ok  '}  ${shown} (${fileType})`)
    for (const i of [...errors, ...warnings]) {
      const label = i.severity === 'error' ? '' : 'warning '
      console.log(`      ${label}${i.path}  ${i.code}: ${i.message}`)
      if (gha) console.log(`::${i.severity} file=${shown},title=${i.code}::${i.path} ${i.message}`)
    }
    // A manifest also checks its whole set: listed files, checksums, and domain rules on the combined library.
    if (fileType === 'manifest' && !errors.length) {
      const setIssues = await validator.set(file)
      const setErrors = setIssues.filter((i) => i.severity === 'error')
      if (setErrors.length) failed++
      console.log(`${setErrors.length ? 'FAIL' : 'ok  '}  ${shown} (complete set)`)
      for (const i of setIssues) {
        console.log(`      ${i.severity === 'error' ? '' : 'warning '}${i.path}  ${i.code}: ${i.message}`)
        if (gha) console.log(`::${i.severity} file=${shown},title=${i.code}::${i.path} ${i.message}`)
      }
    }
  }

  console.log(`\n${files.length - failed}/${files.length} file(s) valid`)
  if (failed > 0 || files.length === 0) process.exitCode = 1
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
