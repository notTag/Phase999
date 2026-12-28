import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'

import { afterAll, afterEach, beforeAll, expect, inject } from 'vitest'

import { openTestApi } from '../../../scripts/lib/test-api.mjs'
import { BACKEND_CONFIG_FILE_NAME } from '../../backendConfig.js'
import { connectToApi } from '../backend.js'
import { API_TOKEN_FILE_NAME, type ApiConnection } from '../apiClient.js'
import { ApiStorage, type ApiStorageOptions } from '../apiStorage.js'
import { DATABASE_FILE_NAME, StateRepository } from '../stateRepository.js'
import { sqliteStorage, type StateStorage } from '../storage.js'

export const testApi = inject('apiServer')
export const usesApi = testApi !== undefined

type TestApi = Awaited<ReturnType<typeof openTestApi>>

let api: TestApi
let connection: ApiConnection
let tokenFolder: string
const openStorages = new Set<StateStorage>()

if (usesApi) {
  beforeAll(async () => {
    tokenFolder = mkdtempSync(path.join(tmpdir(), 'phase999-341-token-'))
    api = await openTestApi({ ...testApi, userDataPath: tokenFolder })
    connection = await connectToApi({ backend: 'api', url: api.url, cliPath: testApi.binary }, tokenFolder)
  }, 60_000)

  afterEach(async () => {
    for (const storage of openStorages) storage.close()
    openStorages.clear()
    await api.clear()
  })

  afterAll(async () => {
    await api?.close()
    rmSync(tokenFolder, { recursive: true, force: true })
  })
}

export const testServer = () => api

export const testConnection = () => connection

export const prepareUserData = (userDataPath: string) => {
  if (!usesApi) return
  const config = { backend: 'api', url: api.url, cliPath: testApi.binary }
  writeFileSync(path.join(userDataPath, BACKEND_CONFIG_FILE_NAME), JSON.stringify(config))
  copyFileSync(connection.tokenPath, path.join(userDataPath, API_TOKEN_FILE_NAME))
}

export const openApiStorage = (options?: ApiStorageOptions) => {
  const storage = new ApiStorage(connection, options)
  openStorages.add(storage)
  return storage
}

export const openStorage = (userDataPath: string): StateStorage =>
  usesApi ? openApiStorage() : sqliteStorage(new StateRepository(userDataPath))

export type StoredRow = Record<string, unknown>

const withQuotedValues = (sql: string, values: SQLInputValue[]) => {
  const unusedValues = [...values]
  return sql.replaceAll('?', () => `'${String(unusedValues.shift()).replaceAll("'", "''")}'`)
}

const WHOLE_NUMBER = /^(0|-?[1-9]\d*)$/

const withNumbers = (row: StoredRow): StoredRow => {
  const readValue = (value: unknown) => (typeof value === 'string' && WHOLE_NUMBER.test(value) ? Number(value) : value)
  return Object.fromEntries(Object.entries(row).map(([column, value]) => [column, readValue(value)]))
}

export const queryRows = async (userDataPath: string, sql: string, values: SQLInputValue[] = []): Promise<StoredRow[]> => {
  if (usesApi) {
    const rows = await api.query(withQuotedValues(sql, values))
    return rows.map(withNumbers)
  }
  const database = new DatabaseSync(path.join(userDataPath, DATABASE_FILE_NAME))
  try {
    return database.prepare(sql).all(...values)
  } finally {
    database.close()
  }
}

export const clockTime = (time: string) => (usesApi ? expect.any(String) : time)
