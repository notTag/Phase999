import { CURRENT_ORCHESTRATOR_DEFAULT_PROMPT, upgradedOrchestratorDefaultPrompt } from '../../src/shared/projectTypes.js'
import type { ApiBackendConfig, BackendConfig } from '../backendConfig.js'
import { ApiClient, apiConnectionOf, ApiError, notTheApi, type ApiConnection } from './apiClient.js'
import { ApiStorage } from './apiStorage.js'
import { SCHEMA_VERSION, SETTING_DEFAULT_AGENT_ORCHESTRATOR_PROMPT } from './schema.js'
import { StateRepository } from './stateRepository.js'
import { sqliteStorage, type StateStorage } from './storage.js'

const STARTUP_TIMEOUT_MS = 5_000
const DEFAULT_PROMPT_PATH = `/v1/settings/${SETTING_DEFAULT_AGENT_ORCHESTRATOR_PROMPT}`

export type OpenStorage = (onExternalChange?: () => void) => StateStorage

const assertExpectedServer = async (client: ApiClient) => {
  const health = await client.get<{ schemaVersion?: unknown } | null>('/v1/health')
  const schemaVersion = health?.schemaVersion
  if (typeof schemaVersion !== 'number') throw notTheApi(200)
  if (schemaVersion === SCHEMA_VERSION) return
  throw new ApiError({
    reason: `The server has schema version ${schemaVersion}. This app needs version ${SCHEMA_VERSION}.`,
    fix: 'Update whichever is older, then reopen Phase999.',
    mayHaveSaved: false
  })
}

const seedDefaultPrompt = async (client: ApiClient) => {
  const stored = await client.getOrUndefined<{ value: string }>(DEFAULT_PROMPT_PATH)
  const wanted = stored ? upgradedOrchestratorDefaultPrompt(stored.value) : CURRENT_ORCHESTRATOR_DEFAULT_PROMPT
  if (wanted !== stored?.value) await client.send('PUT', DEFAULT_PROMPT_PATH, { body: { value: wanted } })
}

export const connectToApi = async (
  config: ApiBackendConfig,
  userDataPath: string,
  timeoutMs = STARTUP_TIMEOUT_MS
): Promise<ApiConnection> => {
  try {
    const connection = apiConnectionOf(config, userDataPath)
    const client = new ApiClient(connection, { timeoutMs })
    await assertExpectedServer(client)
    await seedDefaultPrompt(client)
    return connection
  } catch (error) {
    throw error instanceof ApiError ? error.startupError(config.url) : error
  }
}

export const prepareStorage = async (config: BackendConfig, userDataPath: string): Promise<OpenStorage> => {
  if (config.backend === 'sqlite') return () => sqliteStorage(new StateRepository(userDataPath))
  const connection = await connectToApi(config, userDataPath)
  return (onExternalChange) => new ApiStorage(connection, { onExternalChange })
}
