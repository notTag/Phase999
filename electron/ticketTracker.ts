import { accessSync, constants, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'

import { shellQuote, type TicketTracker } from '../src/shared/agents.js'
import { cliPortOf, type ApiBackendConfig, type BackendConfig } from './backendConfig.js'
import { DATABASE_FILE_NAME } from './storage/stateRepository.js'

export const TICKET_CLI_FILE_NAME = 'ticket-cli'
const NOTES_DIRECTORY_NAME = 'orchestrator-notes'

const CLI_DEFAULT_PORT = '7338'
const CLI_DEFAULT_USER_DATA = path.join(homedir(), 'Library', 'Application Support', 'Phase999')

const assertCliCanRun = (cliPath: string) => {
  try {
    accessSync(cliPath, constants.X_OK)
  } catch {
    throw new Error(`The CLI at ${cliPath} is missing or can't be run.`)
  }
}

const ticketCliPath = ({ url, cliPath }: ApiBackendConfig, userDataPath: string): string => {
  const port = cliPortOf(url)
  assertCliCanRun(cliPath)
  const cliFindsServerItself = port === CLI_DEFAULT_PORT && userDataPath === CLI_DEFAULT_USER_DATA
  if (cliFindsServerItself) return cliPath
  const launcherPath = path.join(userDataPath, TICKET_CLI_FILE_NAME)
  const launcher = [
    '#!/bin/sh',
    `export PHASE999_USER_DATA=${shellQuote(userDataPath)}`,
    `export PHASE999_API_PORT=${port}`,
    `exec ${shellQuote(cliPath)} "$@"`,
    ''
  ].join('\n')
  const unfinishedPath = `${launcherPath}.${process.pid}`
  mkdirSync(userDataPath, { recursive: true })
  writeFileSync(unfinishedPath, launcher, { mode: 0o755 })
  renameSync(unfinishedPath, launcherPath)
  return launcherPath
}

export const ticketTrackerOf = (backend: BackendConfig, userDataPath: string): TicketTracker => {
  const notesRoot = path.join(userDataPath, NOTES_DIRECTORY_NAME)
  return backend.backend === 'api'
    ? { cliPath: ticketCliPath(backend, userDataPath), notesRoot }
    : { databasePath: path.join(userDataPath, DATABASE_FILE_NAME), notesRoot }
}
