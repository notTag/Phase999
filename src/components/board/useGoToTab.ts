import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { phase999Api } from '@/services/phase999Api'
import type { OpenTab } from '@/shared/openSessions'
import { canGoToAgentTab, type Ticket } from '@/shared/projectTypes'
import { attemptTabFocus, tabMissNotice } from './focusAgentTab'

const isTabMissing = async ({ terminalId, title }: OpenTab): Promise<boolean> => {
  if (terminalId === 'warp') return false
  try {
    const tabFind = await phase999Api.findTerminalTab(terminalId, title)
    return tabFind.outcome === 'not-found'
  } catch {
    return false
  }
}

export const useGoToTab = (currentTicket: () => Ticket) => {
  const isTabGone = ref(false)
  const isFocusingTab = ref(false)
  const goToTabError = ref<string | null>(null)
  const goToTabAnnouncement = ref('')

  const agentTab = computed((): OpenTab | null => {
    const ticket = currentTicket()
    const { terminalId, tabTitle } = ticket.agentRun ?? {}
    const canGoToTab = phase999Api.canFocusTerminalTab() && canGoToAgentTab(ticket)
    return canGoToTab && terminalId && tabTitle ? { terminalId, title: tabTitle } : null
  })
  const showsGoToTab = computed(() => agentTab.value !== null)
  const isGoToTabInactive = computed(() => isTabGone.value || isFocusingTab.value)
  const goToTabTooltip = computed(() => {
    const terminalId = agentTab.value?.terminalId
    if (isTabGone.value) return tabMissNotice(terminalId)
    return terminalId === 'warp'
      ? "Open Warp — Warp can't focus a specific tab"
      : "Bring this ticket's agent tab to the front"
  })

  let latestRequest = 0
  const startRequest = () => {
    const request = ++latestRequest
    return { isStale: () => request !== latestRequest }
  }

  const resetForNewRun = () => {
    latestRequest++
    isTabGone.value = false
    isFocusingTab.value = false
    goToTabError.value = null
    goToTabAnnouncement.value = ''
  }

  const isTabStillOpening = () => {
    const { agentRun } = currentTicket()
    return agentRun?.status === 'running' && !agentRun.launchedAt
  }

  const checkTab = async () => {
    if (!agentTab.value || isFocusingTab.value || isTabStillOpening()) return
    const request = startRequest()
    const isMissing = await isTabMissing(agentTab.value)
    if (request.isStale()) return
    isTabGone.value = isMissing
    if (!isMissing) goToTabAnnouncement.value = ''
  }

  const goToTab = async () => {
    if (!agentTab.value || isGoToTabInactive.value) return
    const request = startRequest()
    isFocusingTab.value = true
    goToTabError.value = null
    goToTabAnnouncement.value = ''
    const attempt = await attemptTabFocus(agentTab.value)
    if (request.isStale()) return
    isFocusingTab.value = false
    if (attempt.outcome === 'failed') goToTabError.value = attempt.notice
    if (attempt.outcome === 'missed') {
      isTabGone.value = true
      goToTabAnnouncement.value = attempt.notice
    }
  }

  const runIdentity = computed(() => {
    const { id, agentRun } = currentTicket()
    return JSON.stringify([id, agentRun?.startedAt, agentRun?.sessionId, agentRun?.terminalId, agentRun?.tabTitle])
  })
  const runStatus = computed(() => currentTicket().agentRun?.status)
  const runLaunchedAt = computed(() => currentTicket().agentRun?.launchedAt)
  watch(
    [runIdentity, runStatus, runLaunchedAt],
    ([identity], [previousIdentity]) => {
      if (identity !== previousIdentity) resetForNewRun()
      void checkTab()
    },
    { immediate: true }
  )

  onMounted(() => window.addEventListener('focus', checkTab))
  onBeforeUnmount(() => window.removeEventListener('focus', checkTab))

  return { showsGoToTab, isGoToTabInactive, goToTabTooltip, goToTabError, goToTabAnnouncement, goToTab }
}
