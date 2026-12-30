import { lstatSync, readFileSync } from 'node:fs'
import path from 'node:path'

export const BACKEND_CONFIG_FILE_NAME = 'backend.json'

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]'])

export interface ApiBackendConfig {
  backend: 'api'
  url: string
  cliPath: string
}

export type BackendConfig = { backend: 'sqlite' } | ApiBackendConfig

export interface StartupProblem {
  title: string
  where: string
  reason: string
  fix: string
}

export class StartupError extends Error {
  readonly title: string
  readonly body: string

  constructor({ title, where, reason, fix }: StartupProblem) {
    super(reason)
    this.title = title
    this.body = [where, reason, `${fix} The SQLite file was not opened.`].join('\n\n')
  }

  get text() {
    return `${this.title}\n\n${this.body}`
  }
}

const CLI_HOSTS = new Set(['127.0.0.1', 'localhost'])

export const cliPortOf = (apiUrl: string): string => {
  const { protocol, hostname, port, pathname, origin } = new URL(apiUrl)
  const isReachable = protocol === 'http:' && CLI_HOSTS.has(hostname) && pathname === '/'
  if (!isReachable) throw new Error(`The CLI can only use a server on this Mac over http, not ${origin}.`)
  return port || '80'
}

const isLoopback = (url: URL) => LOOPBACK_HOSTS.has(url.hostname)

const apiUrlFrom = (text: string): string | undefined => {
  if (!URL.canParse(text)) return undefined
  const url = new URL(text)
  const isAllowed = url.protocol === 'https:' || (url.protocol === 'http:' && isLoopback(url))
  return isAllowed ? `${url.origin}${url.pathname}`.replace(/\/+$/, '') : undefined
}

const isFilledText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''

const parsedJson = (text: string): { value: unknown } | undefined => {
  try {
    return { value: JSON.parse(text) }
  } catch {
    return undefined
  }
}

export const readBackendConfig = (userDataPath: string): BackendConfig => {
  const configPath = path.join(userDataPath, BACKEND_CONFIG_FILE_NAME)
  const refusal = (reason: string) =>
    new StartupError({
      title: 'Phase999 could not read its backend setting',
      where: configPath,
      reason,
      fix: 'Fix the file, then reopen Phase999.'
    })

  let text: string
  try {
    if (!lstatSync(configPath, { throwIfNoEntry: false })) return { backend: 'sqlite' }
    text = readFileSync(configPath, 'utf8')
  } catch (error) {
    throw refusal(`The file could not be read (${(error as NodeJS.ErrnoException).code}).`)
  }

  const parsed = parsedJson(text)
  if (!parsed) throw refusal('The file is not valid JSON.')
  const { backend, url, cliPath } = (parsed.value ?? {}) as Record<string, unknown>
  if (backend === 'sqlite') return { backend }
  if (backend !== 'api') throw refusal('"backend" must be "sqlite" or "api".')
  if (!isFilledText(url)) throw refusal('"url" is required when "backend" is "api".')
  const apiUrl = apiUrlFrom(url)
  if (!apiUrl) {
    throw refusal(
      '"url" must start with https://, or with http:// for a server on this Mac (127.0.0.1 or localhost). Requests to it carry your API token.'
    )
  }
  if (!isFilledText(cliPath) || !path.isAbsolute(cliPath)) {
    throw refusal('"cliPath" must be the full path to the CLI, starting with "/".')
  }
  return { backend, url: apiUrl, cliPath }
}
