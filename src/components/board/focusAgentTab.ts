import { phase999Api } from '@/services/phase999Api'
import { ipcErrorMessage } from '@/shared/ipcError'
import type { OpenTab } from '@/shared/openSessions'

const TAB_GONE_NOTICE = 'That tab is no longer open.'
const TAB_GONE_OR_RENAMED_NOTICE = "Couldn't find that tab. It may be closed, or the agent renamed it."

const tabMissNotice = (terminalId: string) => (terminalId === 'iterm2' ? TAB_GONE_OR_RENAMED_NOTICE : TAB_GONE_NOTICE)

export const focusAgentTab = async ({ terminalId, title }: OpenTab): Promise<string | null> => {
  try {
    const focusResult = await phase999Api.focusTerminalTab(terminalId, title)
    return focusResult === 'focused' ? null : tabMissNotice(terminalId)
  } catch (error) {
    return ipcErrorMessage(error)
  }
}
