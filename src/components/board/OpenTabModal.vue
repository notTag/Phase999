<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, useId, type Ref } from 'vue'
import OpenTabCloseConfirm from '@/components/OpenTabCloseConfirm.vue'
import OpenTabDialog, { CHECKING, CHECK_FAILED, NONE_ACTIVE } from '@/components/OpenTabDialog.vue'
import OpenTabRows from '@/components/OpenTabRows.vue'
import { useOpenTabClose } from '@/components/openTabClose'
import { useOpenTabFocus, type RowErrors } from '@/components/openTabFocus'
import { ipcErrorMessage } from '@/shared/ipcError'
import type { OpenSession } from '@/shared/openSessions'
import { LEAD_ORCHESTRATOR_RUN_KEY, isRemoteMachine } from '@/shared/projectTypes'
import { useMachinesStore } from '@/stores/machines'
import { checkOpenSessions, type SessionList } from '@/stores/openSessions'
import { useBoardContext } from './boardContext'
import { TicketTrackerError, useLeadLaunch } from './leadLaunch'

const props = defineProps<{ laneId?: string }>()
const emit = defineEmits<{ close: [] }>()

const { store, projectPath, laneName } = useBoardContext()
const machines = useMachinesStore()
const { leadRunBlocker, startLead } = useLeadLaunch()

type LeadStatus = 'checking' | 'running' | 'stopped' | 'unchecked'

const leadNoteId = useId()

const leadStatus = ref<LeadStatus>('checking')
const leadSession = ref<OpenSession>()
const leadStarting = ref(false)
const leadStartError = ref<string | null>(null)
const laneList = ref<SessionList>()
const ticketList = ref<SessionList>()

const rowErrors: RowErrors = reactive(new Map())
const tabFocus = useOpenTabFocus(rowErrors, () => emit('close'))

const removeFrom = (list: Ref<SessionList | undefined>, closedKey: string) => {
  if (!list.value) return
  list.value = { ...list.value, sessions: list.value.sessions.filter(({ key }) => key !== closedKey) }
}

const removeClosedSession = ({ key, owner }: OpenSession, leadStillRunning: OpenSession | undefined) => {
  if (owner.kind === 'lead') return showLead(leadStillRunning)
  removeFrom(owner.kind === 'lane' ? laneList : ticketList, key)
}

const tabClose = useOpenTabClose(store, rowErrors, removeClosedSession)

defineExpose({ closeConfirmOnEscape: tabClose.cancel })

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
    { heading: props.laneId ? 'Lane orchestrator' : 'Lane orchestrators', list: laneList.value, showsCount: !props.laneId },
    { heading: 'Ticket tabs', list: ticketList.value, showsCount: true }
  ].map(({ heading, list, showsCount }) => {
    const sessions = list?.sessions ?? []
    const isIncomplete = Boolean(list?.isIncomplete) && sessions.length > 0
    const count = showsCount && sessions.length > 0 ? sessions.length : null
    return { heading, message: listMessage(list), sessions, count, isIncomplete }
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
  const check = checkOpenSessions(store, projectPath.value, undefined, props.laneId)
  check.lead.then(showLead, () => (leadStatus.value = 'unchecked'))
  check.lanes.catch(() => FAILED_LIST).then((list) => (laneList.value = list))
  check.tickets.catch(() => FAILED_LIST).then((list) => (ticketList.value = list))
}

onMounted(checkSessions)

let isClosed = false
onBeforeUnmount(() => (isClosed = true))

const runLead = async () => {
  if (leadStarting.value) return
  leadStarting.value = true
  leadStartError.value = null
  try {
    showLead(await startLead())
  } catch (error) {
    const startError = error instanceof TicketTrackerError ? error.message : `Couldn't start the Lead: ${ipcErrorMessage(error)}`
    leadStartError.value = startError
    if (isClosed) store.error = startError
  } finally {
    leadStarting.value = false
  }
}
</script>

<template>
  <OpenTabDialog :title="laneId ? `Active Sessions: ${laneName(laneId)}` : 'Active Sessions'" @close="emit('close')">
    <section v-for="section in sections" :key="section.heading" class="open-tab-list">
      <h3 class="eyebrow">
        <span>{{ section.heading }}</span>
        <span v-if="section.count">{{ section.count }}</span>
      </h3>
      <p v-if="section.message" class="open-tab-empty" role="status">{{ section.message }}</p>
      <OpenTabRows v-else-if="section.sessions.length > 0" :sessions="section.sessions" :tab-focus="tabFocus" :tab-close="tabClose" :row-errors="rowErrors" />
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
  </OpenTabDialog>
  <OpenTabCloseConfirm :tab-close="tabClose" />
</template>
