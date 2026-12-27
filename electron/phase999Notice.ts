import type { MessageBoxOptions, MessageBoxReturnValue } from 'electron'
import { statSync } from 'node:fs'
import path from 'node:path'

export const PHASE999_RELEASE_URL = 'https://github.com/notTag/ProjectTrackerElectronApp/releases/tag/v0.15.0'

const DOWNLOAD_BUTTON = 0
const LATER_BUTTON = 1
const QUIT_BUTTON = 0

const DOWNLOAD_NOTICE = {
  type: 'info',
  message: 'Project999 is now Phase999',
  detail:
    "Auto-update can't install the new app, so you need to download it once.\n\nBefore you open Phase999, stop your agents and quit Project999. Phase999 then copies your data. After that you can delete Project999.",
  buttons: ['Download Phase999', 'Later'],
  defaultId: DOWNLOAD_BUTTON,
  cancelId: LATER_BUTTON
} satisfies MessageBoxOptions

const MOVED_NOTICE = {
  type: 'info',
  message: 'Your data has moved to Phase999',
  detail:
    'Project999 will now quit. Open Phase999 to see your tickets.\n\nYou can delete Project999 from your Applications folder.',
  buttons: ['Quit'],
  defaultId: QUIT_BUTTON,
  cancelId: QUIT_BUTTON
} satisfies MessageBoxOptions

interface NoticeHost {
  userDataPath: string
  showMessageBox: (options: MessageBoxOptions) => Promise<Pick<MessageBoxReturnValue, 'response'>>
  openExternal: (url: string) => Promise<void>
}

const hasMovedToPhase999 = (userDataPath: string) => {
  const phase999DatabasePath = path.join(path.dirname(userDataPath), 'Phase999', 'phase999.sqlite')
  const databaseSize = statSync(phase999DatabasePath, { throwIfNoEntry: false })?.size ?? 0
  return databaseSize > 0
}

const reportOpenFailure = (error: unknown) => console.warn(`Could not open ${PHASE999_RELEASE_URL}`, error)

export const canOpenBoardAfterNotice = async ({ userDataPath, showMessageBox, openExternal }: NoticeHost) => {
  if (hasMovedToPhase999(userDataPath)) {
    await showMessageBox(MOVED_NOTICE)
    return false
  }
  const { response } = await showMessageBox(DOWNLOAD_NOTICE)
  if (response === DOWNLOAD_BUTTON) await openExternal(PHASE999_RELEASE_URL).catch(reportOpenFailure)
  return true
}
