import { DEFAULT_AGENT } from '../src/shared/projectTypes.js'

const CLI_PATH_PLACEHOLDER = '{cli}'
const SQLITE_COMMANDS = ['sqlite3', '/usr/bin/sqlite3']
const STUBBED_AND_GIT_COMMANDS = ['git', 'gh', 'osascript', 'mise']
const RTK_REWRITTEN_COMMANDS = ['rtk git', 'rtk gh', 'rtk ls', 'rtk read', 'rtk grep', 'rtk wc']

const defaultExtraArgs = (agentId: string, cliPath?: string): string[] => {
  if (agentId !== DEFAULT_AGENT.id) return []
  const trackerCommands = cliPath === undefined ? SQLITE_COMMANDS : [cliPath, `'${cliPath}'`]
  const allowedCommands = [...trackerCommands, ...STUBBED_AND_GIT_COMMANDS, ...RTK_REWRITTEN_COMMANDS]
  return ['--allowedTools', ...allowedCommands.map((command) => `Bash(${command}:*)`)]
}

export const evalExtraArgs = (configuredArgs: string | undefined, agentId: string, cliPath?: string): string[] => {
  if (configuredArgs === undefined) return defaultExtraArgs(agentId, cliPath)
  const configuredWords = configuredArgs.split(/\s+/).filter(Boolean)
  return configuredWords.map((word) => word.replaceAll(CLI_PATH_PLACEHOLDER, cliPath ?? ''))
}
