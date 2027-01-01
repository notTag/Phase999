import { execFileSync, spawn } from 'node:child_process'
import { realpathSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import electronBinary from 'electron'

import { readCheckoutPaths, resolveDevPort } from './dev.mjs'
import {
  backupLiveDb,
  makeScratch,
  makeThrowawayProject,
  pointScanAtScratch,
  quoteSql,
  sqlite,
  withoutDevServer
} from './lib/isolated-app.mjs'
import { appVariable } from './lib/live-data.mjs'
import { mainCheckoutPath } from './lib/project-path.mjs'
import { onOneLine, silenceExperimentalWarnings } from './lib/script-output.mjs'

const LOOPBACK = '127.0.0.1'
const logToStderr = (message) => console.error(`[test-app] ${message}`)

const valueAfter = (argv, flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined)

export const parseArgs = (argv) => {
  const portArg = valueAfter(argv, '--port')
  const port = Number(portArg)
  if (portArg !== undefined && !(Number.isInteger(port) && port > 0 && port <= 65535)) {
    throw new Error(`--port must be a port number, got "${portArg}".`)
  }
  return {
    ticketId: valueAfter(argv, '--ticket'),
    port: portArg === undefined ? undefined : port,
    dev: argv.includes('--dev'),
    seedPath: seedPathFrom(argv),
    noAgents: argv.includes('--no-agents')
  }
}

const seedPathFrom = (argv) => {
  const seedPath = valueAfter(argv, '--seed')
  const isMissing = !seedPath || seedPath.startsWith('--')
  if (argv.includes('--seed') && isMissing) throw new Error('--seed needs a JSON file path.')
  return seedPath
}

export const asSpaceId = (value) => (/^[1-9]\d*$/.test(String(value ?? '').trim()) ? String(value).trim() : null)

const ticketNumberOf = (ticketRef) => /^#?\d+$/.test(ticketRef) ? Number(ticketRef.replace('#', '')) : null

export const ticketMatch = (ticketRef, projectPath) => {
  const ticketNumber = ticketNumberOf(ticketRef)
  if (ticketNumber === null) return `id = ${quoteSql(ticketRef)}`
  return `number = ${ticketNumber} AND project_path = ${quoteSql(projectPath)}`
}

export const originSpaceOf = (dbPath, ticketRef, projectPath) => {
  const rows = sqlite(dbPath, `SELECT 'run=' || coalesce(json_extract(agent_run_json, '$.spaceId'), '') FROM tickets WHERE ${ticketMatch(ticketRef, projectPath)}`)
  if (!rows) throw new Error(`--ticket ${ticketRef} matches no ticket in ${projectPath}.`)
  return asSpaceId(rows.replace('run=', ''))
}

export const resolveOriginSpace = ({ ticketId, dbPath, inheritedSpace, projectPath }) =>
  ticketId ? originSpaceOf(dbPath, ticketId, projectPath) : asSpaceId(inheritedSpace)

export const testAppLine = ({ port, pid, userData, scratch, space }) =>
  `TEST_APP port=${port} pid=${pid} userData=${userData} scratch=${scratch} space=${space ?? 'none'}`

const freePort = () =>
  new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, LOOPBACK, () => {
      const { port } = probe.address()
      probe.close(() => resolve(port))
    })
  })

const build = (dev) => {
  const buildArgs = dev ? ['x', 'tsc', '-p', 'tsconfig.electron.json'] : ['run', 'build']
  execFileSync('bun', buildArgs, { stdio: ['ignore', process.stderr, process.stderr] })
}

export const appEnvironment = ({ dev, userData, space }) => {
  const baseEnv = dev ? { ...process.env, VITE_DEV_SERVER_URL: ownDevServerUrl() } : withoutDevServer(process.env)
  const { PHASE999_ORIGIN_SPACE: _inheritedSpace, PROJECT999_ORIGIN_SPACE: _legacySpace, ...env } = baseEnv
  const spaceEnv = space ? { PHASE999_ORIGIN_SPACE: space } : {}
  return { ...env, ...spaceEnv, PHASE999_USER_DATA: userData, PHASE999_TEST_INSTANCE: '1' }
}

const ownDevServerUrl = () => {
  const resolved = resolveDevPort(process.env, readCheckoutPaths())
  if (resolved.error) throw new Error(resolved.error)
  return `http://${LOOPBACK}:${resolved.port}`
}

const loadTestBoardTools = async () => {
  silenceExperimentalWarnings()
  await import('./lib/typescript-resolver.mjs')
  return import('./lib/test-seed.mjs')
}

export const boardPreparation = async ({ seedPath, noAgents }) => {
  if (!seedPath && !noAgents) return () => undefined
  const { readSeed, seedTestBoard, turnOffAgents } = await loadTestBoardTools()
  const seed = seedPath && readSeed(seedPath)
  return ({ scratch, userData, projectPath }) => {
    try {
      if (seed) seedTestBoard({ userData, projectPath, seed })
      if (noAgents) turnOffAgents({ userData, projectPath })
    } catch (error) {
      rmSync(scratch, { recursive: true, force: true })
      throw error
    }
  }
}

const launch = async () => {
  const options = parseArgs(process.argv.slice(2))
  const prepareBoard = await boardPreparation(options)
  build(options.dev)
  const { scratch, userData, projectsDir, dbPath } = makeScratch('pt-test-app-')
  backupLiveDb(dbPath, logToStderr)
  pointScanAtScratch(dbPath, projectsDir)
  const testBoardPath = path.join(projectsDir, 'test-board')
  makeThrowawayProject(testBoardPath)
  prepareBoard({ scratch, userData, projectPath: testBoardPath })

  const inheritedSpace = appVariable(process.env, 'ORIGIN_SPACE')
  const projectPath = mainCheckoutPath()
  const space = resolveOriginSpace({ ticketId: options.ticketId, dbPath, inheritedSpace, projectPath })
  const port = options.port ?? (await freePort())
  const app = spawn(electronBinary, ['.', `--remote-debugging-port=${port}`], {
    env: appEnvironment({ dev: options.dev, userData, space }),
    detached: true,
    stdio: 'ignore'
  })
  app.unref()
  console.log(testAppLine({ port, pid: app.pid, userData, scratch, space }))
}

const entryScriptUrl = () => {
  const entryScriptPath = process.argv[1]
  return entryScriptPath ? pathToFileURL(realpathSync(entryScriptPath)).href : null
}

if (import.meta.url === entryScriptUrl()) {
  launch().catch((error) => {
    console.error(onOneLine(error.message))
    process.exit(1)
  })
}
