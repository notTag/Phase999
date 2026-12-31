import { existsSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import { readBackendConfig, type ApiBackendConfig } from '../electron/backendConfig.js'
import { LEGACY_DATABASE_FILE_NAME, legacyUserDataPathBeside } from '../electron/legacyNames.js'
import { apiConnectionOf } from '../electron/storage/apiClient.js'
import { ApiStorage } from '../electron/storage/apiStorage.js'
import { connectToApi } from '../electron/storage/backend.js'
import { DATABASE_FILE_NAME, StateRepository } from '../electron/storage/stateRepository.js'
import { ticketTrackerOf } from '../electron/ticketTracker.js'
import { buildApiServer, openTestApi } from '../scripts/lib/test-api.mjs'
import {
  createSeedState,
  sqlStringLiteral,
  type Phase999State,
  type ProjectRecord,
  type SwimLane,
  type Ticket,
  type TicketTracker
} from '../src/shared/projectTypes.js'
import { EVAL_TICKET_NUMBER } from './fixtures.js'

export type Row = Record<string, unknown>

export interface LaneMove {
  from: string
  to: string
}

export interface EvalTracker {
  promptTracker: TicketTracker
  readTicket: (ticketId: string) => Promise<Row | undefined>
  readMoves: (ticketId: string) => Promise<LaneMove[]>
  close: () => Promise<void>
}

export interface EvalApi {
  binary: string
  administratorUrl: string
}

interface TrackerSeed {
  userDataPath: string
  project: ProjectRecord
  lanes: SwimLane[]
  ticket: Ticket
}

const EVAL_BACKENDS = ['sqlite', 'api']

export const evalBackend = (): string => {
  const backend = process.env.EVAL_BACKEND || 'sqlite'
  if (!EVAL_BACKENDS.includes(backend)) throw new Error(`EVAL_BACKEND must be sqlite or api, got "${backend}"`)
  return backend
}

export const openEvalApi = async (): Promise<{ api: EvalApi | undefined; remove: () => void }> => {
  if (evalBackend() === 'sqlite') return { api: undefined, remove: () => undefined }
  const administratorUrl = process.env.TEST_DATABASE_URL
  if (!administratorUrl) {
    throw new Error('EVAL_BACKEND=api needs Postgres: set TEST_DATABASE_URL. See "API server" in README.md for how to start it.')
  }
  const { binary, remove } = await buildApiServer()
  return { api: { binary, administratorUrl }, remove }
}

const MOVE_LOG_SQL = `
  CREATE TABLE eval_moves (ticket_id TEXT, from_lane TEXT, to_lane TEXT, at TEXT DEFAULT CURRENT_TIMESTAMP);
  CREATE TRIGGER eval_move_log AFTER UPDATE OF lane_id ON tickets
  WHEN OLD.lane_id IS NOT NEW.lane_id
  BEGIN
    INSERT INTO eval_moves (ticket_id, from_lane, to_lane) VALUES (OLD.id, OLD.lane_id, NEW.lane_id);
  END;
`

const queryDatabase = (databasePath: string, sql: string, ...values: (string | number)[]): Row[] => {
  const database = new DatabaseSync(databasePath, { readOnly: true })
  try {
    return database.prepare(sql).all(...values)
  } finally {
    database.close()
  }
}

export const openSqliteTracker = ({ userDataPath, project, lanes, ticket }: TrackerSeed): EvalTracker => {
  const { number: _number, ...numberlessTicket } = ticket
  const repository = new StateRepository(userDataPath)
  repository.upsertProject(project)
  for (const lane of lanes) repository.createSwimLane(project.path, lane)
  repository.createTicket(project.path, numberlessTicket)
  repository.close()

  const databasePath = path.join(userDataPath, DATABASE_FILE_NAME)
  const database = new DatabaseSync(databasePath)
  database.prepare('UPDATE tickets SET number = ? WHERE id = ?').run(EVAL_TICKET_NUMBER, ticket.id)
  database.exec(MOVE_LOG_SQL)
  database.close()

  return {
    promptTracker: ticketTrackerOf({ backend: 'sqlite' }, userDataPath),
    readTicket: async (ticketId) => queryDatabase(databasePath, 'SELECT * FROM tickets WHERE id = ?', ticketId)[0],
    readMoves: async (ticketId) => {
      const rows = queryDatabase(databasePath, 'SELECT from_lane, to_lane FROM eval_moves WHERE ticket_id = ? ORDER BY rowid', ticketId)
      return rows.map((row) => ({ from: String(row.from_lane), to: String(row.to_lane) }))
    },
    close: async () => undefined
  }
}

const seededState = (project: ProjectRecord, lanes: SwimLane[]): Phase999State => {
  const seed = createSeedState()
  return {
    ...seed,
    scanDirectories: [path.dirname(project.path)],
    snapshot: { ...seed.snapshot, projects: [project] },
    boards: { [project.path]: { lanes, tickets: [] } }
  }
}

const seedApi = async (config: ApiBackendConfig, { userDataPath, project, lanes, ticket }: TrackerSeed) => {
  const { number: _number, ...numberlessTicket } = ticket
  const connection = await connectToApi(config, userDataPath)
  const storage = new ApiStorage(connection)
  try {
    await storage.getState()
    await storage.saveState(seededState(project, lanes))
    await storage.createTicket(project.path, numberlessTicket)
  } finally {
    storage.close()
  }
}

const movesBetween = (laneIds: string[]): LaneMove[] =>
  laneIds.slice(1).map((laneId, index) => ({ from: laneIds[index], to: laneId }))

export const openApiTracker = async (evalApi: EvalApi, seed: TrackerSeed): Promise<EvalTracker> => {
  mkdirSync(seed.userDataPath, { recursive: true })
  const api = await openTestApi({ ...evalApi, userDataPath: seed.userDataPath })
  const config: ApiBackendConfig = { backend: 'api', url: api.url, cliPath: evalApi.binary }
  const readRows = (sql: string): Promise<Row[]> => api.query(sql)
  try {
    await seedApi(config, seed)
    await api.query(`UPDATE tickets SET number = ${EVAL_TICKET_NUMBER} WHERE id = ${sqlStringLiteral(seed.ticket.id)}`)
  } catch (error) {
    await api.close()
    throw error
  }
  return {
    promptTracker: ticketTrackerOf(config, seed.userDataPath),
    readTicket: async (ticketId) => (await readRows(`SELECT * FROM tickets WHERE id = ${sqlStringLiteral(ticketId)}`))[0],
    readMoves: async (ticketId) => {
      const visits = await readRows(
        `SELECT lane_id FROM ticket_lane_visits WHERE ticket_id = ${sqlStringLiteral(ticketId)} ORDER BY entered_at, id`
      )
      return movesBetween(visits.map((visit) => String(visit.lane_id)))
    },
    close: api.close
  }
}

const REAL_USER_DATA_PATH = path.join(homedir(), 'Library', 'Application Support', 'Phase999')
const REAL_DATABASE_PATHS = [
  path.join(REAL_USER_DATA_PATH, DATABASE_FILE_NAME),
  path.join(legacyUserDataPathBeside(REAL_USER_DATA_PATH), LEGACY_DATABASE_FILE_NAME)
]
const existingRealDatabasePaths = () => REAL_DATABASE_PATHS.filter((databasePath) => existsSync(databasePath))

export const readApiState = async (config: ApiBackendConfig, userDataPath: string): Promise<Phase999State> => {
  const storage = new ApiStorage(apiConnectionOf(config, userDataPath))
  try {
    return await storage.peekState()
  } finally {
    storage.close()
  }
}

export const strayTicketsIn = (state: Phase999State, sandboxPrefix: string): number => {
  const boards = Object.entries(state.boards ?? {})
  const strayTickets = boards.flatMap(([projectPath, { tickets }]) =>
    tickets.filter((ticket) => ticket.number === EVAL_TICKET_NUMBER || projectPath.startsWith(sandboxPrefix))
  )
  return strayTickets.length
}

const strayRowsInDatabase = (databasePath: string, sandboxPrefix: string): number => {
  const sql = 'SELECT count(*) AS stray FROM tickets WHERE number = ? OR project_path LIKE ?'
  const [row] = queryDatabase(databasePath, sql, EVAL_TICKET_NUMBER, `${sandboxPrefix}%`)
  return Number(row.stray)
}

export const realTrackerStrayRows = async (sandboxPrefix: string): Promise<number> => {
  const databaseCounts = existingRealDatabasePaths().map((databasePath) => strayRowsInDatabase(databasePath, sandboxPrefix))
  const databaseTotal = databaseCounts.reduce((total, count) => total + count, 0)
  const backend = readBackendConfig(REAL_USER_DATA_PATH)
  if (backend.backend === 'sqlite') return databaseTotal
  const apiState = await readApiState(backend, REAL_USER_DATA_PATH)
  return databaseTotal + strayTicketsIn(apiState, sandboxPrefix)
}

export interface LiveLane {
  id: string
  name: string
  agentPrompt: string
  agentFilePath: string
}

const lanesInDatabase = (projectPath: string): LiveLane[] => {
  const [databasePath] = existingRealDatabasePaths()
  if (!databasePath) return []
  const sql = 'SELECT id, name, agent_prompt, agent_file_path FROM swim_lanes WHERE project_path = ?'
  const rows = queryDatabase(databasePath, sql, projectPath)
  return rows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    agentPrompt: String(row.agent_prompt),
    agentFilePath: String(row.agent_file_path ?? '')
  }))
}

export const livePromptedLanes = async (projectPath: string): Promise<LiveLane[]> => {
  const backend = readBackendConfig(REAL_USER_DATA_PATH)
  const lanes: LiveLane[] =
    backend.backend === 'sqlite'
      ? lanesInDatabase(projectPath)
      : ((await readApiState(backend, REAL_USER_DATA_PATH)).boards?.[projectPath]?.lanes ?? [])
  return lanes.filter((lane) => lane.agentPrompt.trim() !== '')
}
