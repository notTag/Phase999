import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { DEFAULT_AGENT_START_LIMIT, isAgentStartLimit } from '../src/shared/launchSettings.js'
import { appVariable } from './legacyNames.js'

export const LAUNCH_SETTINGS_FILE_NAME = 'launch-settings.json'

const DISABLE_GPU_FLAG = '--disable-gpu'

interface StoredLaunchSettings {
  hardwareAcceleration: boolean
  agentStartLimit: number
}

export interface LaunchSettings {
  hardwareAcceleration: boolean
  savedHardwareAcceleration: boolean
  forcedOff: boolean
}

const settingsPathIn = (userDataPath: string) => path.join(userDataPath, LAUNCH_SETTINGS_FILE_NAME)

const readStoredSettings = (userDataPath: string): Partial<Record<keyof StoredLaunchSettings, unknown>> => {
  try {
    const stored = JSON.parse(readFileSync(settingsPathIn(userDataPath), 'utf8'))
    const isSettingsObject = typeof stored === 'object' && stored !== null && !Array.isArray(stored)
    return isSettingsObject ? stored : {}
  } catch {
    return {}
  }
}

const readSavedHardwareAcceleration = (userDataPath: string): boolean =>
  readStoredSettings(userDataPath).hardwareAcceleration !== false

export const readAgentStartLimit = (userDataPath: string): number => {
  const { agentStartLimit } = readStoredSettings(userDataPath)
  return isAgentStartLimit(agentStartLimit) ? agentStartLimit : DEFAULT_AGENT_START_LIMIT
}

const isForcedOff = (env: NodeJS.ProcessEnv, argv: string[]): boolean =>
  appVariable(env, 'DISABLE_GPU') === '1' || argv.includes(DISABLE_GPU_FLAG)

export const readLaunchSettings = (userDataPath: string, env: NodeJS.ProcessEnv, argv: string[]): LaunchSettings => {
  const savedHardwareAcceleration = readSavedHardwareAcceleration(userDataPath)
  const forcedOff = isForcedOff(env, argv)
  const hardwareAcceleration = savedHardwareAcceleration && !forcedOff
  return { hardwareAcceleration, savedHardwareAcceleration, forcedOff }
}

export const writeLaunchSettings = (userDataPath: string, changes: Partial<StoredLaunchSettings>) => {
  const settings = { ...readStoredSettings(userDataPath), ...changes }
  const settingsPath = settingsPathIn(userDataPath)
  const partialWritePath = `${settingsPath}.partial`
  writeFileSync(partialWritePath, JSON.stringify(settings))
  renameSync(partialWritePath, settingsPath)
}

export const saveAgentStartLimit = (userDataPath: string, agentStartLimit: unknown): number => {
  if (!isAgentStartLimit(agentStartLimit)) throw new Error('Invalid agent start limit.')
  writeLaunchSettings(userDataPath, { agentStartLimit })
  return readAgentStartLimit(userDataPath)
}
