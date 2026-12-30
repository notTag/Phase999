import { DEFAULT_AGENT } from '../src/shared/projectTypes.js'

const CLI_PATH_PLACEHOLDER = '{cli}'
const SQLITE_COMMANDS = ['sqlite3', '/usr/bin/sqlite3']
const API_COMMANDS = [CLI_PATH_PLACEHOLDER, `'${CLI_PATH_PLACEHOLDER}'`]
const SHARED_COMMANDS = ['git', 'gh', 'osascript', 'mise', 'rtk']

const defaultExtraArgs = (agentId: string, usesApi: boolean): string => {
  if (agentId !== DEFAULT_AGENT.id) return ''
  const trackerCommands = usesApi ? API_COMMANDS : SQLITE_COMMANDS
  const allowedTools = [...trackerCommands, ...SHARED_COMMANDS].map((command) => `Bash(${command}:*)`)
  return ['--allowedTools', ...allowedTools].join(' ')
}

export const evalExtraArgs = (configuredArgs: string | undefined, agentId: string, cliPath?: string): string[] => {
  const extraArgs = configuredArgs ?? defaultExtraArgs(agentId, cliPath !== undefined)
  const words = extraArgs.split(/\s+/).filter(Boolean)
  return words.map((word) => word.replaceAll(CLI_PATH_PLACEHOLDER, cliPath ?? ''))
}
