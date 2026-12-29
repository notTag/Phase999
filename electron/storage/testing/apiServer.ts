import type { TestProject } from 'vitest/node'

import { buildApiServer } from '../../../scripts/lib/test-api.mjs'

declare module 'vitest' {
  export interface ProvidedContext {
    apiServer: { binary: string; administratorUrl: string }
  }
}

export default async (project: TestProject) => {
  const administratorUrl = process.env.TEST_DATABASE_URL
  if (!administratorUrl) {
    throw new Error('#341: TEST_DATABASE_URL is not set. See "API server" in README.md for how to start Postgres.')
  }
  const { binary, remove } = await buildApiServer()
  project.provide('apiServer', { binary, administratorUrl })
  return remove
}
