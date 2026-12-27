import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { appVariable } from './legacyNames.js'

export const LAUNCH_SETTINGS_FILE_NAME = 'launch-settings.json'

const DISABLE_GPU_VARIABLE = 'PROJECT999_DISABLE_GPU'
const DISABLE_GPU_FLAG = '--disable-gpu'

interface StoredLaunchSettings {
  hardwareAcceleration: boolean
}

export interface LaunchSettings extends StoredLaunchSettings {
  savedHardwareAcceleration: boolean
  override: string | null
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

const activeOverride = (env: NodeJS.ProcessEnv, argv: string[]): string | null => {
  if (appVariable(env, 'DISABLE_GPU') === '1') return DISABLE_GPU_VARIABLE
  if (argv.includes(DISABLE_GPU_FLAG)) return DISABLE_GPU_FLAG
  return null
}

export const readLaunchSettings = (userDataPath: string, env: NodeJS.ProcessEnv, argv: string[]): LaunchSettings => {
  const savedHardwareAcceleration = readSavedHardwareAcceleration(userDataPath)
  const override = activeOverride(env, argv)
  const hardwareAcceleration = savedHardwareAcceleration && override === null
  return { hardwareAcceleration, savedHardwareAcceleration, override }
}

export const writeLaunchSettings = (userDataPath: string, settings: StoredLaunchSettings) => {
  const settingsPath = settingsPathIn(userDataPath)
  const partialWritePath = `${settingsPath}.partial`
  writeFileSync(partialWritePath, JSON.stringify(settings))
  renameSync(partialWritePath, settingsPath)
}
