import { phase999Api } from '@/services/phase999Api'
import { ipcErrorMessage } from '@/shared/ipcError'
import type { OpenTab } from '@/shared/openSessions'
import { useProjectsStore } from '@/stores/projects'

const TAB_GONE_NOTICE = 'That tab is no longer open.'
const TAB_GONE_OR_RENAMED_NOTICE = "Couldn't find that tab. It may be closed, or the agent renamed it."

export type TabFocusAttempt = { outcome: 'focused' } | { outcome: 'missed' | 'failed'; notice: string }

export const tabMissNotice = (terminalId?: string) => (terminalId === 'iterm2' ? TAB_GONE_OR_RENAMED_NOTICE : TAB_GONE_NOTICE)

const checkRunsNow = () => void useProjectsStore().reconcileAgentRuns().catch(() => undefined)

export const attemptTabFocus = async ({ terminalId, title }: OpenTab): Promise<TabFocusAttempt> => {
  try {
    const focusResult = await phase999Api.focusTerminalTab(terminalId, title)
    if (focusResult === 'focused') return { outcome: 'focused' }
    if (focusResult === 'not-found') checkRunsNow()
    return { outcome: 'missed', notice: tabMissNotice(terminalId) }
  } catch (error) {
    return { outcome: 'failed', notice: ipcErrorMessage(error) }
  }
}

export const focusAgentTab = async (tab: OpenTab): Promise<string | null> => {
  const attempt = await attemptTabFocus(tab)
  return attempt.outcome === 'focused' ? null : attempt.notice
}
