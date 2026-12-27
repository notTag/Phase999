<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { ipcErrorMessage } from '@/shared/ipcError'
import type { OpenSession } from '@/shared/openSessions'
import { LEAD_ORCHESTRATOR_RUN_KEY, isRemoteMachine } from '@/shared/projectTypes'
import { useMachinesStore } from '@/stores/machines'
import { checkOpenSessions, type SessionList } from '@/stores/openSessions'
import { useBoardContext } from './boardContext'
import { focusAgentTab } from './focusAgentTab'
import { useLeadLaunch } from './leadLaunch'

const emit = defineEmits<{ close: [] }>()

const { store, projectPath } = useBoardContext()
const machines = useMachinesStore()
const { leadRunBlocker, startLead } = useLeadLaunch()

const CHECKING = 'Checking…'
const NONE_ACTIVE = 'None active'
const CHECK_FAILED = "Couldn't check. Reopen this window to try again."

type LeadStatus = 'checking' | 'running' | 'stopped' | 'unchecked'

const titleId = useId()
const leadNoteId = useId()
const closeButton = ref<HTMLButtonElement | null>(null)

const leadStatus = ref<LeadStatus>('checking')
const leadSession = ref<OpenSession>()
const leadStarting = ref(false)
const leadStartError = ref<string | null>(null)
const laneList = ref<SessionList>()
const ticketList = ref<SessionList>()

const focusingKey = ref<string | null>(null)
const focusError = ref<{ key: string; message: string } | null>(null)

const listMessage = (list: SessionList | undefined) => {
  if (!list) return CHECKING
  if (list.sessions.length > 0) return null
  return list.isIncomplete ? CHECK_FAILED : NONE_ACTIVE
}

const sections = computed(() => [
  {
    heading: 'Lead orchestrator',
    message: leadStatus.value === 'checking' ? CHECKING : null,
    sessions: leadSession.value ? [leadSession.value] : [],
    count: null,
    isIncomplete: false
  },
  ...[
    { heading: 'Lane orchestrators', list: laneList.value },
    { heading: 'Ticket tabs', list: ticketList.value }
  ].map(({ heading, list }) => {
    const sessions = list?.sessions ?? []
    const isIncomplete = Boolean(list?.isIncomplete) && sessions.length > 0
    return { heading, message: listMessage(list), sessions, count: sessions.length || null, isIncomplete }
  })
])

const showsLeadAction = computed(() => leadStatus.value === 'stopped' || leadStatus.value === 'unchecked')

const leadUncheckedNote = computed(() => {
  const leadRun = store.headlessOrchestratorRun(projectPath.value, LEAD_ORCHESTRATOR_RUN_KEY)
  const leadHost = leadRun?.status === 'running' ? leadRun.host : undefined
  const silentMachine = leadHost && isRemoteMachine(leadHost) ? machines.labelOf(leadHost) : 'This Mac'
  return `${silentMachine} didn't answer, so the Lead may already be running there. Reopen this window to check again.`
})

const showLead = (session: OpenSession | undefined) => {
  leadSession.value = session
  leadStatus.value = session ? 'running' : 'stopped'
}

const FAILED_LIST: SessionList = { sessions: [], isIncomplete: true }

const checkSessions = async () => {
  await store.refresh()
  const check = checkOpenSessions(store, projectPath.value)
  check.lead.then(showLead, () => (leadStatus.value = 'unchecked'))
  check.lanes.catch(() => FAILED_LIST).then((list) => (laneList.value = list))
  check.tickets.catch(() => FAILED_LIST).then((list) => (ticketList.value = list))
}

onMounted(() => {
  closeButton.value?.focus()
  void checkSessions()
})

let isClosed = false
onBeforeUnmount(() => (isClosed = true))

const goToTab = async (session: OpenSession, event: MouseEvent) => {
  if (!session.tab || focusingKey.value) return
  const row = event.currentTarget as HTMLButtonElement
  focusingKey.value = session.key
  focusError.value = null
  const missNotice = await focusAgentTab(session.tab)
  focusingKey.value = null
  if (!missNotice) return emit('close')
  focusError.value = { key: session.key, message: missNotice }
  await nextTick()
  row.focus()
}

const runLead = async () => {
  if (leadStarting.value) return
  leadStarting.value = true
  leadStartError.value = null
  try {
    showLead(await startLead())
  } catch (error) {
    const startError = `Couldn't start the Lead: ${ipcErrorMessage(error)}`
    leadStartError.value = startError
    if (isClosed) store.error = startError
  } finally {
    leadStarting.value = false
  }
}
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <section class="modal open-tab-modal" role="dialog" aria-modal="true" :aria-labelledby="titleId">
      <header class="open-tab-header">
        <h2 :id="titleId">Open Tab</h2>
        <button
          ref="closeButton"
          type="button"
          class="secondary icon-button"
          title="Close (Esc)"
          aria-label="Close"
          @click="emit('close')"
        >
          ×
        </button>
      </header>
      <div class="open-tab-lists">
        <section v-for="section in sections" :key="section.heading" class="open-tab-list">
          <h3 class="eyebrow">
            <span>{{ section.heading }}</span>
            <span v-if="section.count">{{ section.count }}</span>
          </h3>
          <p v-if="section.message" class="open-tab-empty" role="status">{{ section.message }}</p>
          <ul v-else-if="section.sessions.length > 0">
            <li v-for="session in section.sessions" :key="session.key">
              <component
                :is="session.tab ? 'button' : 'div'"
                class="open-tab-row"
                :type="session.tab ? 'button' : undefined"
                :disabled="session.tab && focusingKey === session.key ? true : undefined"
                :aria-busy="focusingKey === session.key ? true : undefined"
                @click="goToTab(session, $event)"
              >
                <span v-if="session.ticketNumber" class="open-tab-number">#{{ session.ticketNumber }}</span>
                <span class="open-tab-name" :title="session.name">{{ session.name }}</span>
                <span v-if="!session.tab" class="open-tab-pill">headless</span>
                <span v-if="session.machineRef" class="open-tab-pill" :title="machines.labelOf(session.machineRef)">
                  {{ machines.labelOf(session.machineRef) }}
                </span>
                <span v-if="session.laneName" class="open-tab-lane" :title="session.laneName">{{ session.laneName }}</span>
                <span class="open-tab-go" aria-hidden="true">
                  <template v-if="session.tab">{{ focusingKey === session.key ? '…' : '↗' }}</template>
                </span>
              </component>
              <p v-if="focusError?.key === session.key" class="open-tab-note field-error" role="alert">
                {{ focusError.message }}
              </p>
            </li>
          </ul>
          <div v-else-if="showsLeadAction">
            <div class="open-tab-row" :class="{ 'has-action': leadStatus === 'stopped' }">
              <span class="open-tab-name">{{ leadStatus === 'stopped' ? 'Not running' : "Couldn't check" }}</span>
              <button
                v-if="leadStatus === 'stopped'"
                type="button"
                :disabled="leadStarting || Boolean(leadRunBlocker)"
                :aria-describedby="leadRunBlocker ? leadNoteId : undefined"
                @click="runLead"
              >
                {{ leadStarting ? 'Starting…' : 'Run' }}
              </button>
            </div>
            <p v-if="leadStatus === 'unchecked'" class="open-tab-note field-error" role="alert">{{ leadUncheckedNote }}</p>
            <p v-else-if="leadStartError" class="open-tab-note field-error" role="alert">{{ leadStartError }}</p>
            <p v-if="leadStatus === 'stopped' && leadRunBlocker" :id="leadNoteId" class="open-tab-note">{{ leadRunBlocker }}</p>
          </div>
          <p v-if="section.isIncomplete" class="open-tab-note field-error" role="alert">{{ CHECK_FAILED }}</p>
        </section>
      </div>
    </section>
  </div>
</template>
