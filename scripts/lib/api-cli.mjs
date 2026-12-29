import './typescript-resolver.mjs'

import { spawnSync } from 'node:child_process'

const { readBackendConfig, StartupError } = await import('../../electron/backendConfig.ts')

const CLI_HOSTS = new Set(['127.0.0.1', 'localhost'])

const backendOf = (userDataPath) => {
  try {
    return readBackendConfig(userDataPath)
  } catch (error) {
    throw error instanceof StartupError ? new Error(error.text) : error
  }
}

const portOf = (url) => {
  const { protocol, hostname, port, pathname } = new URL(url)
  const isReachable = protocol === 'http:' && CLI_HOSTS.has(hostname) && pathname === '/'
  if (!isReachable) throw new Error(`The CLI can only use a server on this Mac over http, not ${new URL(url).origin}.`)
  return port || '80'
}

export const apiCliFor = (userDataPath) => {
  const { backend, url, cliPath } = backendOf(userDataPath)
  if (backend === 'sqlite') return undefined
  const env = { ...process.env, PHASE999_USER_DATA: userDataPath, PHASE999_API_PORT: portOf(url) }
  return (commandArguments, stdio = 'inherit') => {
    const { status, stdout, error } = spawnSync(cliPath, commandArguments, { env, stdio, encoding: 'utf8' })
    if (error) throw new Error(`The CLI at ${cliPath} could not run (${error.code}).`)
    return { exitCode: status ?? 1, stdout }
  }
}
