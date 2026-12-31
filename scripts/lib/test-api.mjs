import { execFile, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const SERVER_SOURCE = fileURLToPath(new URL('../../server', import.meta.url))
const POSTGRES_SESSION = fileURLToPath(new URL('./postgres-session.mjs', import.meta.url))

export const buildApiServer = async () => {
  const buildFolder = mkdtempSync(path.join(tmpdir(), 'phase999-test-api-'))
  const binary = path.join(buildFolder, 'server')
  await execFileAsync('go', ['build', '-o', binary, '.'], { cwd: SERVER_SOURCE })
  return { binary, remove: () => rmSync(buildFolder, { recursive: true, force: true }) }
}

const openPostgres = (databaseUrl) => {
  const session = spawn('bun', [POSTGRES_SESSION, databaseUrl], { stdio: ['pipe', 'pipe', 'inherit'] })
  const waiting = new Map()
  createInterface({ input: session.stdout }).on('line', (line) => {
    const { id, rows, error } = JSON.parse(line)
    const { resolve, reject } = waiting.get(id)
    waiting.delete(id)
    if (error) reject(new Error(error))
    else resolve(rows)
  })
  const exited = once(session, 'exit')
  void exited.then(() => {
    for (const { reject } of waiting.values()) reject(new Error('The Postgres session stopped.'))
  })
  return {
    query: (sql) =>
      new Promise((resolve, reject) => {
        const id = randomUUID()
        waiting.set(id, { resolve, reject })
        session.stdin.write(`${JSON.stringify({ id, sql })}\n`)
      }),
    close: async () => {
      session.stdin.end()
      await exited
    }
  }
}

export const unusedPort = async () => {
  const listener = createServer().listen(0, '127.0.0.1')
  await once(listener, 'listening')
  const { port } = listener.address()
  listener.close()
  await once(listener, 'close')
  return port
}

const startServer = async (binary, env) => {
  const server = spawn(binary, ['serve'], { env, stdio: ['ignore', 'pipe', 'pipe'] })
  let errorOutput = ''
  server.stderr.on('data', (chunk) => (errorOutput += chunk))
  const exited = once(server, 'exit')
  const failed = exited.then(() => {
    throw new Error(`The test API server stopped: ${errorOutput}`)
  })
  failed.catch(() => undefined)
  await Promise.race([once(server.stdout, 'data'), failed])
  return {
    errorOutput: () => errorOutput,
    stop: async () => {
      server.kill('SIGTERM')
      await exited
    }
  }
}

export const openTestApi = async ({ binary, administratorUrl, userDataPath, beforeServing = async () => undefined }) => {
  const databaseName = `phase999_test_${randomUUID().replaceAll('-', '')}`
  const databaseUrl = new URL(administratorUrl)
  databaseUrl.pathname = `/${databaseName}`
  const administrator = openPostgres(administratorUrl)
  await administrator.query(`CREATE DATABASE ${databaseName}`)
  await administrator.query(`ALTER DATABASE ${databaseName} SET synchronous_commit = off`)
  const database = openPostgres(databaseUrl.href)

  const port = await unusedPort()
  const env = {
    ...process.env,
    DATABASE_URL: databaseUrl.href,
    PHASE999_USER_DATA: userDataPath,
    PHASE999_API_PORT: String(port)
  }
  await beforeServing(env)
  let server = await startServer(binary, env)
  const [defaultUser] = await database.query('SELECT id FROM users')
  const tables = await database.query(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN ('schema_meta', 'users')`
  )
  const tableNames = ['users', ...tables.map(({ tablename }) => `"${tablename}"`)].join(', ')
  const deleteEveryRow = [
    `LOCK TABLE ${tableNames} IN ACCESS EXCLUSIVE MODE`,
    ...tables.map(({ tablename }) => `DELETE FROM "${tablename}"`),
    `DELETE FROM users WHERE id <> '${defaultUser.id}'`
  ].join(';\n')

  return {
    port,
    url: `http://127.0.0.1:${port}`,
    databaseUrl: databaseUrl.href,
    errorOutput: () => server.errorOutput(),
    query: database.query,
    stop: () => server.stop(),
    start: async () => {
      server = await startServer(binary, env)
    },
    clear: () => database.query(deleteEveryRow),
    close: async () => {
      await server.stop()
      await database.close()
      await administrator.query(`DROP DATABASE ${databaseName} WITH (FORCE)`)
      await administrator.close()
    }
  }
}
