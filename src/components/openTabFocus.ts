import { nextTick, reactive } from 'vue'
import { focusAgentTab } from '@/components/board/focusAgentTab'
import type { OpenSession } from '@/shared/openSessions'

export type RowErrors = Map<string, string>

export interface OpenTabFocus {
  focusingKey: string | null
  goToTab: (session: OpenSession, event: MouseEvent) => Promise<void>
}

export const useOpenTabFocus = (rowErrors: RowErrors, onFocused: () => void): OpenTabFocus => {
  const tabFocus: OpenTabFocus = reactive({
    focusingKey: null,
    goToTab: async (session: OpenSession, event: MouseEvent) => {
      if (!session.tab || tabFocus.focusingKey) return
      const row = event.currentTarget as HTMLButtonElement
      tabFocus.focusingKey = session.key
      rowErrors.delete(session.key)
      const missNotice = await focusAgentTab(session.tab)
      tabFocus.focusingKey = null
      if (!missNotice) return onFocused()
      rowErrors.set(session.key, missNotice)
      await nextTick()
      row.focus()
    }
  })
  return tabFocus
}
