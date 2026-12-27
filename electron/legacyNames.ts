import path from 'node:path'

const LEGACY_APP_NAME = 'Project999'
const OLDEST_APP_NAME = 'Project Tracker'
const LEGACY_FILE_PREFIX = 'project999'
const FILE_PREFIX = 'phase999'

export const LEGACY_DATABASE_FILE_NAME = `${LEGACY_FILE_PREFIX}.sqlite`

export const legacyUserDataPathBeside = (userDataPath: string) => path.join(path.dirname(userDataPath), LEGACY_APP_NAME)

export const formerUserDataPathsBeside = (userDataPath: string) =>
  [LEGACY_APP_NAME, OLDEST_APP_NAME].map((appName) => path.join(path.dirname(userDataPath), appName))

export const renamedFromLegacy = (fileName: string) =>
  fileName.startsWith(LEGACY_FILE_PREFIX) ? `${FILE_PREFIX}${fileName.slice(LEGACY_FILE_PREFIX.length)}` : fileName

type AppVariable = 'USER_DATA' | 'WEB_PORT' | 'TEST_INSTANCE' | 'ORIGIN_SPACE' | 'DISABLE_GPU'

export const appVariable = (env: NodeJS.ProcessEnv, name: AppVariable) =>
  env[`PHASE999_${name}`] || env[`PROJECT999_${name}`]
