import { execFile, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { describeTicketCli, newSeededFolder, PROJECT, removeFolder } from './ticket-cli-suite.mjs'

const execFileAsync = promisify(execFile)
const SERVER_SOURCE = fileURLToPath(new URL('../server', import.meta.url))
const POSTGRES_QUERY = fileURLToPath(new URL('./lib/postgres-query.mjs', import.meta.url))
const ADMINISTRATOR_URL = process.env.TEST_DATABASE_URL

let buildFolder
let binary

beforeAll(async () => {
  if (!ADMINISTRATOR_URL) {
    throw new Error('#339: TEST_DATABASE_URL is not set. See "API server" in README.md for how to start Postgres.')
  }
  buildFolder = mkdtempSync(path.join(tmpdir(), 't339-server-'))
  binary = path.join(buildFolder, 'server')
  await execFileAsync('go', ['build', '-o', binary, '.'], { cwd: SERVER_SOURCE })
}, 300_000)

afterAll(() => buildFolder && removeFolder(buildFolder))

const queryPostgres = async (databaseUrl, sql) => {
  const { stdout } = await execFileAsync('bun', [POSTGRES_QUERY, databaseUrl, sql])
  return JSON.parse(stdout)
}

const unusedPort = async () => {
  const listener = createServer().listen(0, '127.0.0.1')
  await once(listener, 'listening')
  const { port } = listener.address()
  listener.close()
  await once(listener, 'close')
  return String(port)
}

const startServer = async (env) => {
  const server = spawn(binary, ['serve'], { env, stdio: ['ignore', 'pipe', 'pipe'] })
  let errorOutput = ''
  server.stderr.on('data', (chunk) => (errorOutput += chunk))
  const exited = once(server, 'exit')
  const failed = exited.then(() => {
    throw new Error(`#339: the server stopped: ${errorOutput}`)
  })
  failed.catch(() => {})
  await Promise.race([once(server.stdout, 'data'), failed])
  return {
    errorOutput: () => errorOutput,
    stop: async () => {
      server.kill('SIGTERM')
      await exited
    }
  }
}

const openCli = async () => {
  const userDataPath = newSeededFolder()
  const databaseName = `t339_${randomUUID().replaceAll('-', '')}`
  const databaseUrl = new URL(ADMINISTRATOR_URL)
  databaseUrl.pathname = `/${databaseName}`
  await queryPostgres(ADMINISTRATOR_URL, `CREATE DATABASE ${databaseName}`)

  const port = await unusedPort()
  const baseEnv = { ...process.env, PHASE999_API_PORT: port }
  const serverEnv = { ...baseEnv, DATABASE_URL: databaseUrl.href, PHASE999_USER_DATA: userDataPath }
  await execFileAsync(binary, ['migrate-sqlite', path.join(userDataPath, 'phase999.sqlite')], { env: serverEnv })
  const server = await startServer(serverEnv)

  const spawnCli = (commandArguments, env) =>
    execFileAsync(binary, commandArguments, { env: { ...baseEnv, PHASE999_USER_DATA: '/no/data/folder', ...env } })
  return {
    userDataPath,
    server,
    port,
    spawn: spawnCli,
    run: async (commandArguments) => {
      const { stdout } = await spawnCli(commandArguments).catch((failure) => {
        throw new Error(failure.stderr)
      })
      return JSON.parse(stdout)
    },
    query: (sql) => queryPostgres(databaseUrl.href, sql),
    close: async () => {
      await server.stop()
      await queryPostgres(ADMINISTRATOR_URL, `DROP DATABASE ${databaseName} WITH (FORCE)`)
      removeFolder(userDataPath)
    }
  }
}

describeTicketCli('#339 Go CLI on Postgres', openCli)

describe('#339 Go CLI additions', () => {
  let cli

  beforeEach(async () => {
    cli = await openCli()
  })

  afterEach(() => cli?.close())

  const run = (...commandArguments) =>
    cli.run([...commandArguments, '--project', PROJECT, '--user-data', cli.userDataPath])
  const allTickets = () => cli.query('SELECT * FROM tickets ORDER BY id')
  const numbersOf = (tickets) => tickets.map(({ number }) => number)

  const expectRefusal = async (commandArguments, message) => {
    const before = await allTickets()
    await expect(run(...commandArguments)).rejects.toThrow(message)
    expect(await allTickets()).toEqual(before)
  }

  const textFile = (name, text) => {
    const filePath = path.join(cli.userDataPath, name)
    writeFileSync(filePath, text)
    return filePath
  }

  it('lists tickets by lane, number, run lane and text', async () => {
    const tickets = await run('ticket', 'list')
    expect(numbersOf(tickets)).toEqual([1, 2])
    expect(tickets[0]).toEqual(await run('ticket', 'get', '1'))
    expect(numbersOf(await run('ticket', 'list', '--lane', 'Development'))).toEqual([2])
    expect(numbersOf(await run('ticket', 'list', '--numbers', '#2, 9'))).toEqual([2])
    expect(numbersOf(await run('ticket', 'list', '--watch-lane', 'PRD', '--numbers', '2'))).toEqual([1, 2])
    expect(numbersOf(await run('ticket', 'list', '--search', 'ORIG', '--limit', '1'))).toEqual([1])
    expect(await run('ticket', 'list', '--search', '%')).toEqual([])
    await cli.query(`UPDATE tickets SET agent_run_json = '{"laneId":' WHERE id = 'a2'`)
    expect(numbersOf(await run('ticket', 'list', '--watch-lane', 'dev'))).toEqual([])
    expect(numbersOf(await run('ticket', 'list', '--watch-lane', 'prd'))).toEqual([1])
    const { stdout } = await cli.spawn([
      'ticket', 'list', '--fields', 'title,agentRun.status', '--numbers', '1', '--project', PROJECT, '--user-data', cli.userDataPath
    ])
    expect(stdout.replace(/\s/g, '')).toBe('[{"title":"a1","agentRun.status":"succeeded"}]')
    await expectRefusal(['ticket', 'list', '--fields', 'pr_url'], /Unknown field pr_url.*pullRequestUrl/)
    await expectRefusal(['ticket', 'list', '--lane', ''], 'Missing --lane')
    await expectRefusal(['ticket', 'list', '--numbers', 'x'], 'Not a ticket number')
    await expectRefusal(['ticket', 'list', '--limit', '-1'], 'limit must be')
  })

  it('lists tickets whose lane is no longer on the board', async () => {
    await cli.query(`UPDATE tickets SET lane_id = 'parked', agent_run_json = '{"laneId":"parked"}' WHERE id = 'a2'`)
    expect(numbersOf(await run('ticket', 'list', '--lane', 'parked'))).toEqual([2])
    expect(numbersOf(await run('ticket', 'list', '--watch-lane', 'parked'))).toEqual([2])
    await expectRefusal(['ticket', 'list', '--lane', 'nope'], 'Unknown lane "nope"')
  })

  it('reads one lane and chosen lane fields', async () => {
    expect(await run('lanes', 'list', '--lane', 'prd')).toEqual([{ id: 'prd', name: 'PRD', position: 0 }])
    const lanes = await run('lanes', 'list', '--fields', 'id,nextLaneId,agentPrompt')
    expect(lanes[0]).toEqual({ id: 'unassigned', nextLaneId: null, agentPrompt: null })
    expect(lanes[1]).toEqual({ id: 'prd', nextLaneId: 'dev', agentPrompt: '' })
    await expectRefusal(['lanes', 'list', '--fields', 'prompt'], /Unknown field prompt.*agentPrompt/)
  })

  it('sets a title and guards every edit with --from', async () => {
    expect(await run('ticket', 'update', '1', '--title', ' <New> & 🎉 ', '--from', 'prd')).toMatchObject({ title: '<New> & 🎉' })
    expect(await run('ticket', 'update', '1', '--next-lane', 'Release', '--from', 'PRD')).toMatchObject({ nextLaneId: 'in-dev' })
    await expectRefusal(['ticket', 'update', '1', '--next-lane', 'dev', '--from', 'dev'], 'is in lane "prd", not "dev"')
    await expectRefusal(['ticket', 'update', '1', '--title', ' '], 'Missing --title')
    await expectRefusal(['ticket', 'update', '1', '--from', 'prd'], 'Nothing to update')
  })

  it('saves a pull request and moves in one step', async () => {
    const pullRequest = ['--url', 'https://github.com/o/r/pull/2', '--state', 'open']
    await expectRefusal(['ticket', 'pr', '1', ...pullRequest, '--to', 'dev', '--from', 'in-dev'], 'not "in-dev"')
    const moved = await run('ticket', 'pr', '1', ...pullRequest, '--to', 'dev', '--from', 'prd')
    expect(moved).toMatchObject({ pullRequestState: 'open', laneId: 'dev', from: 'prd', to: 'dev' })
  })

  it('prints and changes a checklist', async () => {
    expect(await run('ticket', 'checklist', '1')).toEqual([])
    await run('ticket', 'checklist', '1', '--add', 'one')
    expect(await run('ticket', 'checklist', '1', '--add', '- two')).toEqual([
      { text: 'one', done: false },
      { text: '- two', done: false }
    ])
    await run('ticket', 'checklist', '1', '--done', '1,2')
    await run('ticket', 'checklist', '1', '--undone', '2')
    expect((await run('ticket', 'checklist', '1')).map(({ done }) => done)).toEqual([true, false])
    const replacement = [{ text: 'only', done: true }]
    expect(await run('ticket', 'checklist', '1', '--file', textFile('list.json', JSON.stringify(replacement)))).toEqual(replacement)
    await expectRefusal(['ticket', 'checklist', '1', '--done', '2'], 'no checklist item 2')
    await expectRefusal(['ticket', 'checklist', '1', '--done', 'x'], 'Not a checklist position')
    await expectRefusal(['ticket', 'checklist', '1', '--add', 'x', '--done', '1'], 'not several')
    await expectRefusal(['ticket', 'checklist', '1', '--file', textFile('bad.json', '[{"text":"x"}]')], 'checklist must be')
  })

  it('sets one version on many tickets, or on none', async () => {
    await expectRefusal(['ticket', 'version', '1.0.0', '1', '98,#99'], 'No tickets #98, #99')
    await expectRefusal(['ticket', 'version', '1.0', '1'], 'Not a semantic version')
    await expectRefusal(['ticket', 'version', '1.0.0'], 'Missing ticket numbers')
    expect(await run('ticket', 'version', 'v1.0.0', '#1', '2,1')).toEqual([
      { number: 1, title: 'a1', from: null, to: '1.0.0' },
      { number: 2, title: 'a2', from: null, to: '1.0.0' }
    ])
  })

  it('lands simultaneous appends', async () => {
    const notes = ['one', 'two', 'three', 'four']
    const append = (note) => run('ticket', 'update', '1', '--append-description-file', textFile(`${note}.md`, note))
    await Promise.all(notes.map(append))
    const { description } = await run('ticket', 'get', '1', '--fields', 'description')
    expect(description.split('\n\n').sort()).toEqual(['Original', ...notes].sort())
  })

  it('never shows the token, and never creates one', async () => {
    const token = readFileSync(path.join(cli.userDataPath, 'api-token'), 'utf8').trim()
    const attempt = (commandArguments, env) => cli.spawn(commandArguments, env).catch((failure) => failure)
    const board = ['--project', PROJECT, '--user-data', cli.userDataPath]
    const outsidePort = { PHASE999_API_PORT: await unusedPort() }
    const succeeded = await attempt(['ticket', 'get', '1', ...board])
    const unreachable = await attempt(['ticket', 'get', '1', ...board], outsidePort)
    expect(unreachable.stderr).toContain(`No answer from the API server at http://127.0.0.1:${outsidePort.PHASE999_API_PORT}`)

    const emptyFolder = path.join(cli.userDataPath, 'empty')
    const withoutToken = await attempt(['lanes', 'list', '--project', PROJECT, '--user-data', emptyFolder])
    expect(withoutToken.stderr).toContain(path.join(emptyFolder, 'api-token'))
    expect(withoutToken.stderr).toContain('must be running')
    expect(existsSync(emptyFolder)).toBe(false)

    textFile('api-token', 'wrong')
    const refused = await attempt(['ticket', 'get', '1', ...board])
    expect(refused.stderr).toContain('refused the token in')
    const outputs = [succeeded, unreachable, withoutToken, refused].flatMap(({ stdout, stderr }) => [stdout, stderr])
    expect([...outputs, cli.server.errorOutput()].join('\n')).not.toContain(token)
  })

  it('finds the main checkout from inside a worktree', async () => {
    const repository = path.join(cli.userDataPath, 'repo')
    const worktree = path.join(cli.userDataPath, 'worktree')
    const git = (...gitArguments) => execFileAsync('git', ['-c', 'user.name=t339', '-c', 'user.email=t339@example.com', ...gitArguments])
    await git('init', '-q', repository)
    await git('-C', repository, 'commit', '-q', '--allow-empty', '-m', 't339')
    await git('-C', repository, 'worktree', 'add', '-q', worktree)
    const failure = await execFileAsync(binary, ['lanes', 'list', '--user-data', cli.userDataPath], {
      cwd: worktree,
      env: { ...process.env, PHASE999_API_PORT: cli.port }
    }).catch((error) => error)
    expect(failure.stderr).toMatch(/Project \S*\/repo does not exist/)
  })

  it('prints its usage', async () => {
    const { stdout } = await cli.spawn(['--help'])
    expect(stdout).toContain('ticket version <version> <n>...')
  })
})
