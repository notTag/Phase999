export interface TestApiOptions {
  binary: string
  administratorUrl: string
  userDataPath: string
  beforeServing?: (env: NodeJS.ProcessEnv) => Promise<void>
}

export interface TestApi {
  port: number
  url: string
  databaseUrl: string
  errorOutput: () => string
  query: (sql: string) => Promise<Record<string, unknown>[]>
  stop: () => Promise<void>
  start: () => Promise<void>
  clear: () => Promise<void>
  close: () => Promise<void>
}

export function buildApiServer(): Promise<{ binary: string; remove: () => void }>
export function openTestApi(options: TestApiOptions): Promise<TestApi>
export function unusedPort(): Promise<number>
