import { nextTick, reactive } from 'vue'
import { focusAgentTab } from '@/components/board/focusAgentTab'
import type { OpenSession } from '@/shared/openSessions'

export interface OpenTabFocus {
  focusingKey: string | null
  error: { key: string; message: string } | null
  goToTab: (session: OpenSession, event: MouseEvent) => Promise<void>
}

export const useOpenTabFocus = (onFocused: () => void): OpenTabFocus => {
  const tabFocus: OpenTabFocus = reactive({
    focusingKey: null,
    error: null,
    goToTab: async (session: OpenSession, event: MouseEvent) => {
      if (!session.tab || tabFocus.focusingKey) return
      const row = event.currentTarget as HTMLButtonElement
      tabFocus.focusingKey = session.key
      tabFocus.error = null
      const missNotice = await focusAgentTab(session.tab)
      tabFocus.focusingKey = null
      if (!missNotice) return onFocused()
      tabFocus.error = { key: session.key, message: missNotice }
      await nextTick()
      row.focus()
    }
  })
  return tabFocus
}
