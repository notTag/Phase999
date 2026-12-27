import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { appVariable } from './legacyNames.js'

export const LAUNCH_SETTINGS_FILE_NAME = 'launch-settings.json'

const DISABLE_GPU_FLAG = '--disable-gpu'

interface StoredLaunchSettings {
  hardwareAcceleration: boolean
}

export interface LaunchSettings extends StoredLaunchSettings {
  savedHardwareAcceleration: boolean
  forcedOff: boolean
}

const settingsPathIn = (userDataPath: string) => path.join(userDataPath, LAUNCH_SETTINGS_FILE_NAME)

const readSavedHardwareAcceleration = (userDataPath: string): boolean => {
  try {
    const stored = JSON.parse(readFileSync(settingsPathIn(userDataPath), 'utf8'))
    return stored?.hardwareAcceleration !== false
  } catch {
    return true
  }
}

const isForcedOff = (env: NodeJS.ProcessEnv, argv: string[]): boolean =>
  appVariable(env, 'DISABLE_GPU') === '1' || argv.includes(DISABLE_GPU_FLAG)

export const readLaunchSettings = (userDataPath: string, env: NodeJS.ProcessEnv, argv: string[]): LaunchSettings => {
  const savedHardwareAcceleration = readSavedHardwareAcceleration(userDataPath)
  const forcedOff = isForcedOff(env, argv)
  const hardwareAcceleration = savedHardwareAcceleration && !forcedOff
  return { hardwareAcceleration, savedHardwareAcceleration, forcedOff }
}

export const writeLaunchSettings = (userDataPath: string, settings: StoredLaunchSettings) => {
  const settingsPath = settingsPathIn(userDataPath)
  const partialWritePath = `${settingsPath}.partial`
  writeFileSync(partialWritePath, JSON.stringify(settings))
  renameSync(partialWritePath, settingsPath)
}
