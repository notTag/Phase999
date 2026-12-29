import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const RESUME_LINE = 'v1.0.0 is tagged but not published. To finish it, open Release… on the Release lane in the app.'
const GH_TOKEN_VALUE = 'token-from-gh'
const ANSWER_EVERYTHING = '--import=data:text/javascript,globalThis.fetch=async()=>new%20Response()'
const releaseScript = path.resolve('scripts/release.mjs')

describe('#391 release script', { timeout: 30_000 }, () => {
  let app

  const git = (...args) => execFileSync('git', args, { cwd: app, encoding: 'utf8', stdio: 'pipe' })
  const writeApp = (fileName, content, mode = 0o644) => {
    const filePath = path.join(app, fileName)
    mkdirSync(path.dirname(filePath), { recursive: true })
    writeFileSync(filePath, content, { mode })
  }
  const release = (variables = {}) => {
    const env = {
      HOME: app,
      PATH: `${path.join(app, 'bin')}:${process.env.PATH}`,
      APPLE_KEYCHAIN_PROFILE: 'notary',
      NODE_OPTIONS: ANSWER_EVERYTHING,
      ...variables
    }
    const { status, stdout, stderr } = spawnSync(process.execPath, [releaseScript], { cwd: app, env, encoding: 'utf8' })
    return { status, output: stdout + stderr, lastLine: stderr.trimEnd().split('\n').at(-1) }
  }
  const stepsRun = () => readFileSync(path.join(app, 'steps.log'), 'utf8').trim().split('\n')
  const logStep = (name) => `require('node:fs').appendFileSync('steps.log', ['${name}', ...process.argv.slice(2), process.env.GH_TOKEN].join(' ') + '\\n')`

  beforeEach(() => {
    app = mkdtempSync(path.join(tmpdir(), 't391-release-script-'))
    const build = { publish: [{ provider: 'github', owner: 'acme', repo: 'app' }] }
    writeApp('package.json', JSON.stringify({ name: 'app', version: '1.0.0', build }))
    writeApp('bin/gh', `#!/bin/sh\necho ${GH_TOKEN_VALUE}\n`, 0o755)
    writeApp('scripts/package.json', '{"type":"commonjs"}')
    writeApp('scripts/build.mjs', `import { createRequire } from 'node:module'\nconst require = createRequire(import.meta.url)\n${logStep('build')}`)
    writeApp('scripts/ensure-release-draft.mjs', `import { createRequire } from 'node:module'\nconst require = createRequire(import.meta.url)\n${logStep('draft')}`)
    writeApp('node_modules/.bin/electron-builder', `#!/usr/bin/env node\n${logStep('publish')}`, 0o755)
    git('init', '-b', 'main')
    git('-c', 'user.email=test@example.com', '-c', 'user.name=Test', '-c', 'commit.gpgsign=false', 'commit', '--allow-empty', '-m', 'first')
  })

  afterEach(() => rmSync(app, { recursive: true, force: true }))

  it('runs every step in order with the gh token and never prints it', () => {
    git('tag', 'v1.0.0')
    const { status, output } = release()
    expect(status).toBe(0)
    expect(stepsRun()).toEqual([
      `build --force ${GH_TOKEN_VALUE}`,
      `draft ${GH_TOKEN_VALUE}`,
      `publish --mac --publish always ${GH_TOKEN_VALUE}`
    ])
    expect(output).not.toContain(GH_TOKEN_VALUE)
    expect(output).not.toContain(RESUME_LINE)
  })

  it('stops at a failed step and ends with the resume line when tagged', () => {
    git('tag', 'v1.0.0')
    writeApp('scripts/build.mjs', 'console.error("build broke"); process.exit(1)')
    writeApp('steps.log', 'none')
    const { status, lastLine } = release()
    expect(status).toBe(1)
    expect(lastLine).toBe(RESUME_LINE)
    expect(stepsRun()).toEqual(['none'])
  })

  it('ends with the resume line when its own check fails after the tag', () => {
    git('tag', 'v1.0.0')
    const { status, output, lastLine } = release({ APPLE_KEYCHAIN_PROFILE: '' })
    expect(status).toBe(1)
    expect(output).toContain('Release aborted before building:')
    expect(lastLine).toBe(RESUME_LINE)
  })

  it('does not mention resuming when there is no tag', () => {
    writeApp('node_modules/.bin/electron-builder', '#!/bin/sh\nexit 1\n', 0o755)
    const { status, output } = release()
    expect(status).toBe(1)
    expect(output).not.toContain('tagged but not published')
  })
})
