// `bun run build`: typecheck, renderer bundle and main-process compile, run in
// parallel. Skips everything when neither the inputs nor the last build's
// output changed. `--force` always rebuilds from a clean out/; dist and release
// use it so a shipped app never rests on the skip check.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'

const INPUT_DIRS = ['src', 'electron', 'assets', 'public']
const INPUT_ENV = /^(VITE_|NODE_ENV$)/
// Outputs are fingerprinted too: `bun run dev` and `bun run web` also write out/main.
const OUTPUT_DIRS = ['out/main', 'out/renderer']
const STAMP_FILE = 'node_modules/.tmp/build-stamp'

const STAGES = [
  { name: 'typecheck', command: 'vue-tsc', args: ['--noEmit'] },
  { name: 'renderer', command: 'vite', args: ['build'] },
  { name: 'main', command: 'tsc', args: ['-p', 'tsconfig.electron.json'] }
]

export const describeFile = (filePath) => {
  const { mtimeMs, size } = statSync(filePath)
  return `${filePath}\0${mtimeMs}\0${size}`
}

const isRelevantFile = (entry) => !entry.isDirectory() && entry.name !== '.DS_Store'

export const filesUnder = (dir) => {
  try {
    const entries = readdirSync(dir, { recursive: true, withFileTypes: true })
    return entries.filter(isRelevantFile).map((entry) => path.join(entry.parentPath, entry.name))
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
}

const topLevelFiles = (root) => {
  const entries = readdirSync(root, { withFileTypes: true })
  return entries.filter(isRelevantFile).map((entry) => path.join(root, entry.name))
}

export const digest = (lines) => createHash('sha256').update(lines.sort().join('\n')).digest('hex')

// ponytail: mtime + size, like make. Installed packages are covered only by
// bun.lock; after hand-editing node_modules, build with --force.
export const fingerprintInputs = (root, env) => {
  const sourceFiles = INPUT_DIRS.flatMap((dir) => filesUnder(path.join(root, dir)))
  const inputFiles = [...topLevelFiles(root), ...sourceFiles]
  const inputVariables = Object.entries(env).filter(([name]) => INPUT_ENV.test(name))
  const variableLines = inputVariables.map(([name, value]) => `${name}=${value}`)
  return digest([...inputFiles.map(describeFile), ...variableLines])
}

export const fingerprintOutputs = (root) => {
  const outputFiles = OUTPUT_DIRS.flatMap((dir) => filesUnder(path.join(root, dir)))
  return digest(outputFiles.map(describeFile))
}

export const readStamp = (stampPath) => {
  try {
    return readFileSync(stampPath, 'utf8')
  } catch {
    return null
  }
}

const runStage = async ({ name, command, args }) => {
  const startedAt = performance.now()
  const binary = path.join('node_modules', '.bin', command)
  const outcome = await promisify(execFile)(binary, args, { maxBuffer: Infinity }).then(
    ({ stdout, stderr }) => ({ succeeded: true, output: `${stdout}${stderr}` }),
    (error) => ({ succeeded: false, output: `${error.stdout ?? ''}${error.stderr ?? ''}` || error.message })
  )
  const seconds = ((performance.now() - startedAt) / 1000).toFixed(2)
  console.log(`${outcome.output}${outcome.succeeded ? '✓' : '✗'} ${name} ${seconds}s`)
  return outcome.succeeded
}

export const build = async ({ force }) => {
  const root = '.'
  // Taken before the stages run, so a file saved mid-build triggers a rebuild.
  const inputs = fingerprintInputs(root, process.env)
  const currentStamp = `${inputs} ${fingerprintOutputs(root)}`
  const isUpToDate = readStamp(STAMP_FILE) === currentStamp
  if (isUpToDate && !force) {
    console.log('Build is up to date (--force to rebuild).')
    return
  }

  rmSync(STAMP_FILE, { force: true })
  rmSync('out', { recursive: true, force: true })
  const results = await Promise.all(STAGES.map(runStage))
  const allSucceeded = results.every(Boolean)
  if (!allSucceeded) {
    // Never leave output that failed its typecheck.
    rmSync('out', { recursive: true, force: true })
    process.exitCode = 1
    return
  }

  mkdirSync(path.dirname(STAMP_FILE), { recursive: true })
  writeFileSync(STAMP_FILE, `${inputs} ${fingerprintOutputs(root)}`)
}

const entryScriptUrl = () => {
  const entryScriptPath = process.argv[1]
  if (!entryScriptPath) return null
  try {
    return pathToFileURL(realpathSync(entryScriptPath)).href
  } catch {
    return null
  }
}
const isRunDirectly = import.meta.url === entryScriptUrl()

if (isRunDirectly) await build({ force: process.argv.includes('--force') })
