import { execFile } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const PT = fileURLToPath(new URL('./pt.mjs', import.meta.url))
const SET_VERSION = fileURLToPath(new URL('./set-ticket-version.mjs', import.meta.url))

const FAKE_CLI = `#!/bin/sh
echo "$PHASE999_API_PORT $PHASE999_USER_DATA $*" >&2
echo '[{"number":4,"title":"Ship it","from":null,"to":"1.2.3"}]'
exit "\${FAKE_EXIT_CODE:-0}"
`

describe('scripts on the API (#341)', () => {
  let folder
  let cliPath

  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'phase999-341-cli-'))
    cliPath = path.join(folder, 'fake-cli')
    writeFileSync(cliPath, FAKE_CLI)
    chmodSync(cliPath, 0o755)
  })

  afterEach(() => rmSync(folder, { recursive: true, force: true }))

  const useApi = (url = 'http://127.0.0.1:7555') =>
    writeFileSync(path.join(folder, 'backend.json'), JSON.stringify({ backend: 'api', url, cliPath }))

  const run = (script, commandArguments, extraEnv = {}) =>
    new Promise((resolve) => {
      const env = { ...process.env, PHASE999_USER_DATA: folder, ...extraEnv }
      execFile('node', [script, ...commandArguments], { env }, (error, stdout, stderr) =>
        resolve({ exitCode: error?.code ?? 0, stdout, stderr })
      )
    })

  const expectNoDatabase = () => expect(readdirSync(folder).filter((name) => name.includes('sqlite'))).toEqual([])

  it('pt runs the CLI with the same arguments and exit code', async () => {
    useApi()
    const commandArguments = ['ticket', 'get', '4', '--project', '/x', '--user-data', folder]
    const { exitCode, stdout, stderr } = await run(PT, commandArguments, { FAKE_EXIT_CODE: '3', PHASE999_USER_DATA: '/elsewhere' })
    expect(exitCode).toBe(3)
    expect(stderr).toBe(`7555 ${folder} ${commandArguments.join(' ')}\n`)
    expect(JSON.parse(stdout)).toHaveLength(1)
    expectNoDatabase()
  })

  it('set-ticket-version runs ticket version and prints its result', async () => {
    useApi()
    const { exitCode, stdout, stderr } = await run(SET_VERSION, ['v1.2.3', '#4,5', '--project', '/x'])
    expect(exitCode).toBe(0)
    expect(stderr).toContain(`7555 ${folder} ticket version 1.2.3 4 5 --project /x\n`)
    expect(stdout).toBe('#4 Ship it: unset → 1.2.3\n')
    const failed = await run(SET_VERSION, ['1.2.3', '4', '--project', '/x'], { FAKE_EXIT_CODE: '2' })
    expect(failed).toMatchObject({ exitCode: 2, stdout: '' })
    expectNoDatabase()
  })

  it('pt finds the setting in the app folder when only a legacy database exists', async () => {
    const applicationSupport = path.join(folder, 'Library/Application Support')
    const appFolder = path.join(applicationSupport, 'Phase999')
    const legacyFolder = path.join(applicationSupport, 'Project999')
    mkdirSync(appFolder, { recursive: true })
    mkdirSync(legacyFolder)
    writeFileSync(path.join(legacyFolder, 'project999.sqlite'), '')
    writeFileSync(path.join(appFolder, 'backend.json'), JSON.stringify({ backend: 'api', url: 'http://127.0.0.1:7555', cliPath }))
    const { exitCode, stderr } = await run(PT, ['lanes', 'list'], { HOME: folder, PHASE999_USER_DATA: '', PROJECT999_USER_DATA: '' })
    expect(exitCode).toBe(0)
    expect(stderr).toBe(`7555 ${appFolder} lanes list\n`)
  })

  it('set-ticket-version looks for SQLite in the same folder as the setting', async () => {
    const { exitCode, stderr } = await run(SET_VERSION, ['1.2.3', '4', '--project', '/x'])
    expect(exitCode).toBe(1)
    expect(stderr).toContain(`No tracker database at ${path.join(folder, 'phase999.sqlite')}`)
  })

  it.each([
    ['pt', PT, ['lanes', 'list', '--project', '/x']],
    ['set-ticket-version', SET_VERSION, ['1.2.3', '4', '--project', '/x']]
  ])('%s refuses a broken config, an unreachable server address and a missing CLI', async (_name, script, commandArguments) => {
    writeFileSync(path.join(folder, 'backend.json'), '{')
    expect(await run(script, commandArguments)).toMatchObject({ exitCode: 1, stderr: expect.stringContaining('not valid JSON') })
    useApi('https://api.example.com')
    expect(await run(script, commandArguments)).toMatchObject({
      exitCode: 1,
      stderr: expect.stringContaining('over http, not https://api.example.com.\n')
    })
    useApi()
    rmSync(cliPath)
    expect(await run(script, commandArguments)).toMatchObject({
      exitCode: 1,
      stderr: expect.stringContaining(`The CLI at ${cliPath} could not run (ENOENT).\n`)
    })
    expectNoDatabase()
  })
})
