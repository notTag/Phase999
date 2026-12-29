import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const APPLICATION_SUPPORT = join(homedir(), 'Library/Application Support')

export const DATABASE_FILE_NAME = 'phase999.sqlite'
export const LEGACY_DATABASE_FILE_NAME = 'project999.sqlite'
export const LIVE_USER_DATA = join(APPLICATION_SUPPORT, 'Phase999')
export const LEGACY_USER_DATA = join(APPLICATION_SUPPORT, 'Project999')

export const existingDatabase = (databasePath, legacyDatabasePath) =>
  !existsSync(databasePath) && existsSync(legacyDatabasePath) ? legacyDatabasePath : databasePath

export const LIVE_DB = existingDatabase(
  join(LIVE_USER_DATA, DATABASE_FILE_NAME),
  join(LEGACY_USER_DATA, LEGACY_DATABASE_FILE_NAME)
)

export const appVariable = (env, name) => env[`PHASE999_${name}`] || env[`PROJECT999_${name}`]

export const appDataFolder = () => resolve(appVariable(process.env, 'USER_DATA') || LIVE_USER_DATA)
