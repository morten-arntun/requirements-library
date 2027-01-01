#!/usr/bin/env node
// Local PR test builds (docs/pr-previews.md). Nothing is published.
//   npm run pr:try -- <n>    build PR <n> in its own temp folder and serve it
//   npm run pr:rm -- <n>     remove the local build of PR <n>
//   npm run pr:rm-all        remove every local PR build
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, statfsSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'

const ROOT = join(tmpdir(), 'reqlib-pr')
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opts })
const out = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8' }).trim()
const dirOf = (n) => join(ROOT, `pr-${n}`)
// One build needs about 250 MB (node_modules and dist). Stop before npm ci with less than this free.
const MIN_FREE_MB = Number(process.env.PR_MIN_FREE_MB ?? 1024)

/** Free space check before installing: a full /tmp (tmpfs on Fedora) leaves empty files behind and a broken build. */
function checkSpace() {
  mkdirSync(ROOT, { recursive: true })
  const { bavail, bsize } = statfsSync(ROOT)
  const freeMb = Math.floor((bavail * bsize) / 2 ** 20)
  if (freeMb >= MIN_FREE_MB) return console.log(`Free space in ${ROOT}: ${freeMb} MB`)
  const builds = readdirSync(ROOT).filter((d) => /^pr-\d+$/.test(d))
  fail(
    `Not enough space in ${ROOT}: ${freeMb} MB free, needs at least ${MIN_FREE_MB} MB.\n` +
      (builds.length ? `${builds.length} local PR builds exist: ${builds.join(', ')}.\n` : '') +
      'Free space with: npm run pr:rm-all   (or npm run pr:rm -- <n>)\n' +
      'Change the limit with PR_MIN_FREE_MB=<MB>.',
  )
}

function prNumber(arg) {
  if (!/^[1-9]\d{0,6}$/.test(arg ?? '')) fail('Give a PR number, for example: npm run pr:try -- 23')
  return arg
}
function fail(msg) {
  console.error(msg)
  process.exit(1)
}

function remove(n) {
  const dir = dirOf(n)
  if (!existsSync(dir)) return console.log(`PR ${n}: no local build`)
  try {
    execFileSync('git', ['worktree', 'remove', '--force', dir], { stdio: 'ignore' })
  } catch {
    // not a worktree of this clone, or already gone; delete the folder below
  }
  rmSync(dir, { recursive: true, force: true })
  console.log(`PR ${n}: removed ${dir}`)
}

function tryPr(n) {
  const dir = dirOf(n)
  checkSpace()
  run('git', ['fetch', '--quiet', 'origin', `pull/${n}/head`])
  const sha = out('git', ['rev-parse', 'FETCH_HEAD'])
  if (existsSync(join(dir, '.git'))) run('git', ['-C', dir, 'checkout', '--quiet', '--detach', sha])
  else {
    rmSync(dir, { recursive: true, force: true })
    run('git', ['worktree', 'add', '--quiet', '--detach', dir, sha])
  }
  console.log(`PR ${n}: building ${sha.slice(0, 7)} in ${dir}`)
  run('npm', ['ci', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: dir })
  run('npm', ['run', 'build', '--silent'], {
    cwd: dir,
    env: { ...process.env, VITE_PREVIEW_PR: n, VITE_PREVIEW_COMMIT: sha },
  })
  if (!existsSync(join(dir, 'dist', 'index.html')))
    fail(`PR ${n}: the build produced no dist/index.html. Check free space, then run: npm run pr:rm -- ${n} && npm run pr:try -- ${n}`)
  writePreviewInfo(n, sha, dir)
  cleanUp(n, dir)
  serve(n, join(dir, 'dist'))
}

// dist/preview-info.json: what this build is (PR title and description from GitHub when `gh`
// works, otherwise the commit message), the changesets and commits it adds to main, and the
// root CHANGELOG.md. Shown by «Endringsinfo» in the preview banner. Never part of a production build.
function writePreviewInfo(n, sha, dir) {
  const tryOut = (cmd, args) => {
    try {
      return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    } catch {
      return ''
    }
  }
  let pr = {}
  const json = tryOut('gh', ['pr', 'view', n, '--json', 'title,body,url,headRefName,author'])
  if (json) pr = JSON.parse(json)
  tryOut('git', ['fetch', '--quiet', 'origin', 'main'])
  const base = tryOut('git', ['merge-base', sha, 'FETCH_HEAD']) || tryOut('git', ['merge-base', sha, 'origin/main'])
  const range = base ? `${base}..${sha}` : sha
  const commits = tryOut('git', ['log', '--format=%h%x09%s', range]).split('\n').filter(Boolean).map((l) => {
    const [hash, ...s] = l.split('\t')
    return { hash, subject: s.join('\t') }
  })
  const added = base ? tryOut('git', ['diff', '--name-only', '--diff-filter=AM', base, sha, '--', '.changeset']).split('\n') : []
  const changesets = added
    .filter((f) => f.endsWith('.md') && !f.endsWith('README.md') && existsSync(join(dir, f)))
    .map((f) => {
      const m = readFileSync(join(dir, f), 'utf8').match(/^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/)
      const level = m?.[1].match(/:\s*(major|minor|patch)/)?.[1] ?? 'none'
      return { level, summary: (m?.[2] ?? '').trim() }
    })
  const changelogFile = join(dir, 'CHANGELOG.md')
  const info = {
    pr: Number(n),
    commit: sha,
    title: pr.title ?? commits[0]?.subject ?? `PR ${n}`,
    description: (pr.body ?? '').replace(/<sub>[\s\S]*?<\/sub>\s*$/, '').trim(),
    url: pr.url,
    branch: pr.headRefName,
    author: pr.author?.login,
    builtAt: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    changesets,
    commits,
    changelog: existsSync(changelogFile) ? readFileSync(changelogFile, 'utf8') : '',
  }
  writeFileSync(join(dir, 'dist', 'preview-info.json'), JSON.stringify(info, null, 2))
  console.log(`PR ${n}: ${info.title}`)
}

/**
 * After a build only dist/ is served. Remove node_modules (~250 MB) and build caches; the worktree
 * source stays (a few MB) so a rerun can check out the next commit. A rerun installs again with npm ci.
 */
function cleanUp(n, dir) {
  for (const p of ['node_modules', 'test-results', 'playwright-report', 'tsconfig.tsbuildinfo']) rmSync(join(dir, p), { recursive: true, force: true })
  console.log(`PR ${n}: removed node_modules and build caches`)
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
}

// Served under /pr-preview/pr-<n>/ so the app uses its own storage (reqlib-preview-<n>)
// and shows the preview banner. Each PR also gets its own port, i.e. its own origin.
function serve(n, dist) {
  const base = `/pr-preview/pr-${n}/`
  const port = 4000 + Number(n)
  if (port > 65535) fail(`PR ${n}: port ${port} is out of range`)
  createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    if (!path.startsWith(base)) {
      res.writeHead(302, { location: base }).end()
      return
    }
    let file = normalize(join(dist, path.slice(base.length)))
    if (!file.startsWith(dist)) return res.writeHead(403).end()
    if (!existsSync(file) || statSync(file).isDirectory()) file = join(dist, 'index.html')
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' })
    res.end(readFileSync(file))
  }).listen(port, '127.0.0.1', () => {
    console.log(`\nPR ${n}: http://localhost:${port}${base}\nStop with Ctrl+C. Remove with: npm run pr:rm -- ${n}`)
  })
}

const [cmd, arg] = process.argv.slice(2)
if (cmd === 'try') tryPr(prNumber(arg))
else if (cmd === 'rm') remove(prNumber(arg))
else if (cmd === 'rm-all') {
  const prs = existsSync(ROOT) ? readdirSync(ROOT).filter((d) => /^pr-\d+$/.test(d)) : []
  prs.forEach((d) => remove(d.slice(3)))
  run('git', ['worktree', 'prune'])
  if (!prs.length) console.log('No local PR builds')
} else fail('Usage: npm run pr:try -- <n> | npm run pr:rm -- <n> | npm run pr:rm-all')
