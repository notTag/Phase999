import './typescript-resolver.mjs'

import { spawnSync } from 'node:child_process'

const { cliPortOf, readBackendConfig, StartupError } = await import('../../electron/backendConfig.ts')

const backendOf = (userDataPath) => {
  try {
    return readBackendConfig(userDataPath)
  } catch (error) {
    throw error instanceof StartupError ? new Error(error.text) : error
  }
}

export const apiCliFor = (userDataPath) => {
  const { backend, url, cliPath } = backendOf(userDataPath)
  if (backend === 'sqlite') return undefined
  const env = { ...process.env, PHASE999_USER_DATA: userDataPath, PHASE999_API_PORT: cliPortOf(url) }
  return (commandArguments, stdio = 'inherit') => {
    const { status, stdout, error } = spawnSync(cliPath, commandArguments, { env, stdio, encoding: 'utf8' })
    if (error) throw new Error(`The CLI at ${cliPath} could not run (${error.code}).`)
    return { exitCode: status ?? 1, stdout }
  }
}
