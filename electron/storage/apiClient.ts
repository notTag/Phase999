import { readFileSync } from 'node:fs'
import path from 'node:path'

import { StartupError, type ApiBackendConfig } from '../backendConfig.js'

export const API_TOKEN_FILE_NAME = 'api-token'

const REQUEST_TIMEOUT_MS = 30_000
const SENDABLE_TOKEN = /^[\x21-\x7e]+$/
const NEVER_CONNECTED_CODES = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH'])

export interface ApiConnection {
  url: string
  token: string
  tokenPath: string
}

export interface ApiClientOptions {
  clientId?: string
  timeoutMs?: number
}

export interface ApiRequest {
  query?: Record<string, string | string[]>
  body?: unknown
}

interface ApiFailure {
  reason: string
  fix: string
  message?: string
  status?: number
  mayHaveSaved: boolean
}

export class ApiError extends Error {
  readonly status?: number
  readonly mayHaveSaved: boolean
  private readonly failure: ApiFailure

  constructor(failure: ApiFailure) {
    super(failure.message ?? failure.reason)
    this.failure = failure
    this.status = failure.status
    this.mayHaveSaved = failure.mayHaveSaved
  }

  startupError(url: string) {
    const { reason, fix } = this.failure
    return new StartupError({ title: 'Phase999 could not connect to its API', where: new URL(url).origin, reason, fix })
  }
}

export const apiConnectionOf = ({ url }: ApiBackendConfig, userDataPath: string): ApiConnection => {
  const tokenPath = path.join(userDataPath, API_TOKEN_FILE_NAME)
  const token = readToken(tokenPath)
  if (token !== undefined) return { url, token, tokenPath }
  throw new ApiError({
    reason: `The API token could not be read from ${tokenPath}.`,
    fix: 'Start the server with this data folder to create it, then reopen Phase999.',
    mayHaveSaved: false
  })
}

const readToken = (tokenPath: string) => {
  try {
    const token = readFileSync(tokenPath, 'utf8').trim()
    return SENDABLE_TOKEN.test(token) ? token : undefined
  } catch {
    return undefined
  }
}

const errorCodeOf = (error: unknown) => {
  const { cause } = error as { cause?: { code?: string } }
  return cause?.code ?? 'no connection'
}

const connectionFailure = (error: unknown, timeoutMs: number): ApiError => {
  if ((error as Error).name === 'TimeoutError') {
    return new ApiError({
      reason: `The server did not answer within ${timeoutMs / 1000} seconds.`,
      fix: 'Check the server, then reopen Phase999.',
      mayHaveSaved: true
    })
  }
  const code = errorCodeOf(error)
  return new ApiError({
    reason: `The server could not be reached (${code}).`,
    fix: 'Start the server, then reopen Phase999.',
    mayHaveSaved: !NEVER_CONNECTED_CODES.has(code)
  })
}

const isJsonObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const jsonOf = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

const apiMessageOf = (answer: unknown): string | undefined => {
  const error = isJsonObject(answer) ? answer.error : undefined
  return isJsonObject(error) && typeof error.message === 'string' ? error.message : undefined
}

export const notTheApi = (status: number) =>
  new ApiError({
    status,
    reason: `The address answered, but not as the Phase999 API (HTTP ${status}).`,
    fix: 'Check "url" in backend.json, then reopen Phase999.',
    mayHaveSaved: false
  })

export class ApiClient {
  readonly clientId?: string
  private readonly timeoutMs: number

  constructor(
    private readonly connection: ApiConnection,
    { clientId, timeoutMs = REQUEST_TIMEOUT_MS }: ApiClientOptions = {}
  ) {
    this.clientId = clientId
    this.timeoutMs = timeoutMs
  }

  get<Answer>(apiPath: string, query?: ApiRequest['query']) {
    return this.send<Answer>('GET', apiPath, { query })
  }

  async getOrUndefined<Answer>(apiPath: string, query?: ApiRequest['query']): Promise<Answer | undefined> {
    try {
      return await this.get<Answer>(apiPath, query)
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return undefined
      throw error
    }
  }

  async send<Answer>(method: string, apiPath: string, { query = {}, body }: ApiRequest = {}): Promise<Answer> {
    const { response, text } = await this.exchange(method, this.addressOf(apiPath, query), body)
    if (response.status === 204) return undefined as Answer
    const answer = jsonOf(text)
    if (!response.ok) throw this.refusalOf(response.status, answer)
    if (answer === undefined) throw notTheApi(response.status)
    return answer as Answer
  }

  openStream(apiPath: string, signal: AbortSignal) {
    return fetch(this.addressOf(apiPath, {}), { headers: this.headers(), redirect: 'manual', signal })
  }

  private async exchange(method: string, address: URL, body: unknown) {
    try {
      const response = await fetch(address, {
        method,
        headers: this.headers(body !== undefined),
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: 'manual',
        signal: AbortSignal.timeout(this.timeoutMs)
      })
      return { response, text: await response.text() }
    } catch (error) {
      throw connectionFailure(error, this.timeoutMs)
    }
  }

  private headers(sendsJson = false): Record<string, string> {
    return {
      Authorization: `Bearer ${this.connection.token}`,
      ...(this.clientId ? { 'X-Client-Id': this.clientId } : {}),
      ...(sendsJson ? { 'Content-Type': 'application/json' } : {})
    }
  }

  private addressOf(apiPath: string, query: Record<string, string | string[]>) {
    const address = new URL(`${this.connection.url}${apiPath}`)
    for (const [name, value] of Object.entries(query)) {
      for (const entry of [value].flat()) address.searchParams.append(name, entry)
    }
    return address
  }

  private refusalOf(status: number, answer: unknown): ApiError {
    const message = apiMessageOf(answer)
    if (status === 401) {
      return new ApiError({
        status,
        reason: `The server rejected the API token in ${this.connection.tokenPath}.`,
        fix: 'Start the server with this data folder, then reopen Phase999.',
        mayHaveSaved: false
      })
    }
    if (status === 503) {
      return new ApiError({
        status,
        reason: "The server can't reach its Postgres database.",
        fix: 'Start Postgres, then reopen Phase999.',
        mayHaveSaved: true
      })
    }
    const isServerFault = status >= 500
    if (!isServerFault && message === undefined) return notTheApi(status)
    return new ApiError({
      status,
      message: isServerFault ? undefined : message,
      reason: `The server returned an error (HTTP ${status}).`,
      fix: 'Check the server, then reopen Phase999.',
      mayHaveSaved: isServerFault
    })
  }
}
