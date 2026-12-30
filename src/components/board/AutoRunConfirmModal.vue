<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import ModelField from '@/components/ModelField.vue'
import MachineSelect from '@/components/machines/MachineSelect.vue'
import RemotePathField from '@/components/machines/RemotePathField.vue'
import { TERMINAL_TARGETS } from '@/shared/openInTargets'
import {
  autoRunUsesWorktrees,
  canAutoApprove,
  canRunInBackground,
  effectiveMachine,
  findAgent,
  heldTicketsText,
  isHeld,
  isRemoteMachine,
  knownLeadOrchestratorSettings,
  knownSessionWindows,
  laneRunner,
  laneScriptPath,
  leadOrchestratorTabTitle,
  openWindowHint,
  queuedTicketWindow,
  scriptMachineRefusal,
  scriptPathRefusal,
  scriptSectionsOf,
  sessionWindowsFor,
  ticketNumbersText,
  type SessionWindowChoice,
  type SessionWindows,
  type SwimLane,
  type Ticket
} from '@/shared/projectTypes'
import { HEADLESS_AUTO_RUN_ID, autoRunStartPicks, type AutoRunChoice } from '@/shared/autoRun'
import { useMachinesStore } from '@/stores/machines'
import { useBoardContext } from './boardContext'

const props = defineProps<{ lane: SwimLane; tickets: Ticket[]; startsOrchestratorOnly?: boolean; startsNow?: boolean; heldTickets?: Ticket[] }>()
const emit = defineEmits<{ close: []; confirm: [choice: AutoRunChoice] }>()

const { agents, autoRunDefaults, board, openInStore, preferences, projectPath, store } = useBoardContext()
const machines = useMachinesStore()

const ticketRunner = computed(() => (props.startsOrchestratorOnly ? 'none' : laneRunner(props.lane, 'agent')))
const orchestratorRunner = computed(() => laneRunner(props.lane, 'orchestrator'))
const showsTicketColumn = computed(() => ticketRunner.value !== 'none')
const showsOrchestratorColumn = computed(() => orchestratorRunner.value !== 'none')
const isTwoColumn = computed(() => showsTicketColumn.value && showsOrchestratorColumn.value)

const startPicks = autoRunStartPicks(props.lane, autoRunDefaults.value, agents.value, openInStore.selectedId)
const [onlyTicket] = props.tickets.length === 1 ? props.tickets : []
const isKnownAgent = (candidateId: string | undefined) => agents.value.some((agent) => agent.id === candidateId)
const ticketAgentId = isKnownAgent(onlyTicket?.agentId) ? onlyTicket?.agentId : undefined
const ticketKeepsStartAgent = !ticketAgentId || ticketAgentId === startPicks.agentId
const agentId = ref(ticketAgentId ?? startPicks.agentId)
const model = ref(onlyTicket?.model ?? (ticketKeepsStartAgent ? startPicks.model : ''))
const orchestratorAgentId = ref(startPicks.orchestratorAgentId)
const orchestratorModel = ref(startPicks.orchestratorModel)
const terminalId = ref(startPicks.terminalId)
const isHeadless = computed(() => terminalId.value === HEADLESS_AUTO_RUN_ID)
const autoApprove = ref(false)
const offersAutoApprove = computed(
  () => ticketRunner.value === 'agent' && !isHeadless.value && canAutoApprove(findAgent(agents.value, agentId.value))
)
const heldTicketToRun = computed(() => props.tickets.find((ticket) => isHeld(ticket, board.value)))
const heldExplanation = computed(() => {
  if (heldTicketToRun.value) {
    const { number, waitsFor = [] } = heldTicketToRun.value
    return `#${number} is held: it waits for ${ticketNumbersText(waitsFor)}. Running it now ends the wait.`
  }
  return props.heldTickets?.length ? `Not included: ${heldTicketsText(props.heldTickets)}` : ''
})
const ticketCount = computed(() => props.tickets.length)
const runTitle = computed(() => {
  if (ticketRunner.value === 'none') {
    return orchestratorRunner.value === 'script'
      ? `Run ${props.lane.name} orchestrator script`
      : `Start ${props.lane.name} orchestrator`
  }
  return ticketCount.value === 1
    ? `Run 1 ticket ${ticketRunner.value}`
    : `Run ${ticketCount.value} ticket ${ticketRunner.value}s, one per ticket`
})
const orchestratorAloneHint = computed(() => {
  const isScript = orchestratorRunner.value === 'script'
  if (laneRunner(props.lane, 'agent') === 'none') {
    return `Nothing runs for the tickets in this lane. Only the orchestrator${isScript ? ' script' : ''} starts.`
  }
  if (isScript) return 'No tickets to run in this lane. Only the orchestrator script starts.'
  return 'No tickets to run in this lane. The orchestrator starts alone and picks up tickets handed to it later.'
})

const laneMachine = ref(startPicks.machine)
const orchestratorMachine = ref(startPicks.orchestratorMachine)
const runLane = computed(() => ({ autoRunHost: laneMachine.value }))
const machineOf = (ticket: Ticket) => effectiveMachine(ticket, runLane.value)
const backgroundAgents = computed(() => agents.value.filter(canRunInBackground))
const orchestratorAgentOptions = computed(() => (isHeadless.value ? backgroundAgents.value : agents.value))
const runsHeadlessOrchestrator = computed(() => backgroundAgents.value.some((agent) => agent.id === orchestratorAgentId.value))
const startsOrchestratorAgent = computed(() => orchestratorRunner.value === 'agent')
const runsOrchestrator = computed(
  () => startsOrchestratorAgent.value && (!isHeadless.value || runsHeadlessOrchestrator.value)
)
const orchestratorScriptStartedRemote = isRemoteMachine(startPicks.orchestratorMachine)
const orchestratorMachinesInRun = computed(() => (runsOrchestrator.value ? [orchestratorMachine.value] : []))
const inheritedAgentLabel = computed(() => {
  if (isHeadless.value) return 'None'
  if (ticketRunner.value === 'agent') return 'Same as ticket agent'
  return `${findAgent(agents.value, agentId.value).name} (default)`
})
const inheritedModelLabel = computed(() => {
  if (orchestratorAgentId.value) return 'CLI default'
  if (ticketRunner.value === 'agent') return 'Same as ticket model'
  return model.value ? `${model.value} (default)` : 'CLI default'
})
const splitsMachines = computed(() => ticketRunner.value === 'agent' && isHeadless.value && runsOrchestrator.value && orchestratorMachine.value !== laneMachine.value)
const remoteMachinesInRun = computed(() => {
  const ticketMachines = ticketRunner.value === 'agent' ? props.tickets.map(machineOf) : []
  const machinesInRun = new Set([...ticketMachines, ...orchestratorMachinesInRun.value])
  return [...machinesInRun].filter(isRemoteMachine)
})
const ticketOverrides = computed(() =>
  props.tickets
    .filter((ticket) => machineOf(ticket) !== laneMachine.value)
    .map((ticket) => `#${ticket.number} runs on ${machines.labelOf(machineOf(ticket))}`)
)
const runBlockers = computed(() =>
  remoteMachinesInRun.value.flatMap((machineRef) => machines.launchBlocker(projectPath.value, machineRef) ?? [])
)
const pathFieldErrors = computed(() =>
  remoteMachinesInRun.value.map((machineRef) => machines.remotePathSaveBlocker(projectPath.value, machineRef))
)
const blockersOutsidePathFields = computed(() => runBlockers.value.filter((blocker) => !pathFieldErrors.value.includes(blocker)))
const scriptRefusals = computed(() => {
  const plan = { tickets: ticketRunner.value, orchestrator: orchestratorRunner.value }
  const pathRefusals = scriptSectionsOf(plan).map((section) => scriptPathRefusal(props.lane, section))
  const machineRefusal = scriptMachineRefusal(props.lane, plan, props.tickets, {
    machineOfTicket: machineOf,
    orchestratorMachine: orchestratorMachine.value,
    labelOf: machines.labelOf
  })
  return [...pathRefusals, machineRefusal].filter((refusal): refusal is string => refusal !== undefined)
})
const machinesReady = computed(() => machines.loaded || remoteMachinesInRun.value.length === 0)
const needsOrchestratorAgent = computed(
  () => props.startsOrchestratorOnly && startsOrchestratorAgent.value && !runsOrchestrator.value
)
const canRun = computed(() => machinesReady.value && runBlockers.value.length === 0 && scriptRefusals.value.length === 0 && !needsOrchestratorAgent.value)

onMounted(() => void machines.loadOnce().catch(() => undefined))

const leadOrchestratorTitle = computed(() => leadOrchestratorTabTitle(projectPath.value))
const leadAlreadyRunning = ref(false)
const wantsLeadOrchestrator = ref(false)
const leadNeedsMessageableAgent = computed(() => isHeadless.value && !runsHeadlessOrchestrator.value)
const leadSettings = computed(() => knownLeadOrchestratorSettings(board.value.leadOrchestratorSettings, agents.value))
const leadOwnAgent = computed(() => {
  const leadAgentId = leadSettings.value.orchestratorAgentId
  return leadAgentId ? findAgent(agents.value, leadAgentId) : undefined
})
const unmessageableLeadAgent = computed(() => {
  const agent = leadOwnAgent.value
  return isHeadless.value && agent && !canRunInBackground(agent) ? agent : undefined
})
const leadLocked = computed(
  () =>
    leadAlreadyRunning.value ||
    !startsOrchestratorAgent.value ||
    leadNeedsMessageableAgent.value ||
    unmessageableLeadAgent.value !== undefined
)
const sessionLead = computed(() => {
  if (props.startsOrchestratorOnly) return isHeadless.value ? 'Runs' : 'Opens in its own'
  return isHeadless.value ? 'Each runs' : 'Each opens in its own'
})
const leadSourceHint = computed(() => {
  if (!leadOwnAgent.value) {
    const source = props.startsOrchestratorOnly ? 'Uses the agent, model and machine above.' : 'Uses the Orchestrator agent, model and machine.'
    return `${source} Prompt: Settings → Lead Orchestrator.`
  }
  const leadModel = leadSettings.value.orchestratorModel
  const agentAndModel = leadModel ? `${leadOwnAgent.value.name} (${leadModel})` : leadOwnAgent.value.name
  const machine = props.startsOrchestratorOnly ? 'the machine above' : 'the Orchestrator machine'
  return `Runs ${agentAndModel} on ${machine}. Agent, model and prompt: Settings → Lead Orchestrator.`
})
const leadHint = computed(() => {
  if (leadAlreadyRunning.value) return `Lead orchestrator already running: ${leadOrchestratorTitle.value}`
  if (!startsOrchestratorAgent.value) {
    const runnerName = orchestratorRunner.value === 'script' ? 'Script' : 'None'
    return `Needs an orchestrator agent, and this lane's Orchestrator is set to ${runnerName}. Change it in lane settings.`
  }
  if (leadNeedsMessageableAgent.value && !props.startsOrchestratorOnly) {
    return 'Headless needs an orchestrator agent that can be messaged. Pick one under Orchestrator → Agent.'
  }
  if (unmessageableLeadAgent.value) {
    return `Headless needs a Lead agent that can be messaged, and ${unmessageableLeadAgent.value.name} can't be. Change it in Settings → Lead Orchestrator → Agent.`
  }
  return `One board-wide session that watches every lane orchestrator. ${leadSourceHint.value}`
})
const leadChecked = computed(() => leadAlreadyRunning.value || (wantsLeadOrchestrator.value && !leadLocked.value))

onMounted(async () => {
  leadAlreadyRunning.value = await store.isLeadOrchestratorRunning(projectPath.value).catch(() => false)
})

const savedSessionWindows = knownSessionWindows(preferences.value.sessionWindows)
const changedSessionWindows = ref<SessionWindowChoice>({})
const sessionWindows = computed(() =>
  sessionWindowsFor(terminalId.value, { ...savedSessionWindows, ...changedSessionWindows.value })
)
const changeSessionWindow = (key: keyof SessionWindows, event: Event) => {
  const { checked } = event.target as HTMLInputElement
  const { [key]: _replaced, ...otherChanges } = changedSessionWindows.value
  const startingWindows = sessionWindowsFor(terminalId.value, savedSessionWindows)
  const isBackToStart = checked === startingWindows[key]
  changedSessionWindows.value = isBackToStart ? otherChanges : { ...otherChanges, [key]: checked }
}
const offersTicketWindow = computed(() => !isHeadless.value && isTwoColumn.value)
const ticketWindowLabel = computed(() => {
  const orchestratorName = orchestratorRunner.value === 'script' ? 'orchestrator script' : 'orchestrator'
  return `Open ticket ${ticketRunner.value}s in a separate window from the ${orchestratorName}`
})
const offersLeadWindow = computed(() => !isHeadless.value && wantsLeadOrchestrator.value && !leadLocked.value)
const terminal = computed(() => TERMINAL_TARGETS.find((target) => target.id === terminalId.value))
const terminalWindowHint = computed(() => (terminal.value ? openWindowHint(terminal.value) : ''))
const hasLocalTickets = computed(
  () => showsTicketColumn.value && props.tickets.some((ticket) => !isRemoteMachine(machineOf(ticket)))
)
const fixedTicketWindow = computed(() => {
  if (props.startsNow || !terminal.value || !hasLocalTickets.value) return undefined
  return queuedTicketWindow(terminal.value, ticketRunner.value)
})
const opensTicketsSeparately = computed(() => fixedTicketWindow.value?.isSeparate ?? sessionWindows.value.ticketsSeparate)
const sharesTicketWindow = computed(
  () => offersTicketWindow.value && !fixedTicketWindow.value && !sessionWindows.value.ticketsSeparate
)
const ticketWindowHintId = computed(() =>
  fixedTicketWindow.value ? 'auto-run-ticket-window-hint' : windowHintIdWhen(sharesTicketWindow.value)
)
const windowChoicesToSave = computed(() => {
  const { ticketsSeparate: _fixedChoice, ...otherChoices } = changedSessionWindows.value
  return fixedTicketWindow.value ? otherChoices : changedSessionWindows.value
})
const sharesLeadWindow = computed(() => offersLeadWindow.value && !sessionWindows.value.leadSeparate)
const windowHintIdWhen = (sharesWindow: boolean) =>
  sharesWindow && terminalWindowHint.value ? 'auto-run-window-hint' : undefined

const placementHint = computed(() => {
  const usesWorktrees = autoRunUsesWorktrees(props.lane)
  const onMachine = ticketRunner.value === 'agent' && isRemoteMachine(laneMachine.value) ? ` on ${machines.labelOf(laneMachine.value)}` : ''
  if (usesWorktrees) return `Each runs in .worktrees/tN${onMachine} on its own branch, cut from freshly fetched main.`
  return `All run in the project directory${onMachine}, on whatever branch it has checked out.`
})

const changeAgent = () => {
  const agent = findAgent(agents.value, agentId.value)
  model.value = agent.defaultModel ?? ''
  if (!orchestratorAgentId.value) orchestratorModel.value = ''
}

const confirm = () =>
  emit('confirm', {
    agentId: agentId.value,
    model: model.value,
    orchestratorAgentId: orchestratorAgentId.value,
    orchestratorModel: orchestratorModel.value,
    terminalId: terminalId.value,
    machine: laneMachine.value,
    orchestratorMachine: orchestratorMachine.value,
    autoApprove: offersAutoApprove.value && autoApprove.value,
    startsLeadOrchestrator: !leadLocked.value && wantsLeadOrchestrator.value,
    changedSessionWindows: windowChoicesToSave.value
  })
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <section class="modal auto-run-modal" :class="{ 'is-two-column': isTwoColumn }" role="alertdialog" aria-labelledby="auto-run-confirm-question" :aria-describedby="heldExplanation ? 'auto-run-held' : undefined">
      <p class="eyebrow">Auto Run · {{ lane.name }}</p>
      <p id="auto-run-confirm-question" class="auto-run-title">{{ runTitle }}</p>
      <p v-if="heldExplanation" id="auto-run-held" class="held-explanation">{{ heldExplanation }}</p>
      <div class="auto-run-columns">
        <section v-if="ticketRunner === 'script'" class="auto-run-column">
          <p class="eyebrow">Ticket scripts</p>
          <p class="auto-run-script-path agent-file-path">{{ laneScriptPath(lane, 'agent') }}</p>
          <p class="field-hint">Runs on this Mac. Change it in lane settings.</p>
        </section>
        <section v-else-if="ticketRunner === 'agent'" class="auto-run-column">
          <p class="eyebrow">Ticket agents</p>
          <label>
            Agent
            <select v-model="agentId" @change="changeAgent">
              <option v-for="agent in agents" :key="agent.id" :value="agent.id">{{ agent.name }}</option>
            </select>
          </label>
          <label>
            Model
            <ModelField v-model="model" :agent="findAgent(agents, agentId)" placeholder="CLI default" />
          </label>
          <label>
            Ticket agents run on
            <MachineSelect v-model="laneMachine" />
          </label>
          <ul v-if="ticketOverrides.length" class="field-hint auto-run-machine-overrides">
            <li v-for="override in ticketOverrides" :key="override">{{ override }}</li>
          </ul>
          <label v-if="offersAutoApprove" class="checkbox-label">
            <input v-model="autoApprove" type="checkbox" />
            Run with --yolo: approve every command without asking
          </label>
        </section>
        <section v-if="orchestratorRunner === 'script'" class="auto-run-column">
          <p v-if="startsOrchestratorOnly" class="field-hint">{{ orchestratorAloneHint }}</p>
          <p v-else class="eyebrow">Orchestrator script</p>
          <p class="auto-run-script-path agent-file-path">{{ laneScriptPath(lane, 'orchestrator') }}</p>
          <p class="field-hint">Runs once, on this Mac. Change it in lane settings.</p>
          <label v-if="orchestratorScriptStartedRemote">
            Machine
            <MachineSelect v-model="orchestratorMachine" />
          </label>
        </section>
        <section v-else-if="orchestratorRunner === 'agent'" class="auto-run-column">
          <p v-if="startsOrchestratorOnly" class="field-hint">{{ orchestratorAloneHint }}</p>
          <p v-else class="eyebrow">Orchestrator</p>
          <label>
            Agent
            <select v-model="orchestratorAgentId" @change="orchestratorModel = ''">
              <option value="">{{ inheritedAgentLabel }}</option>
              <option v-for="agent in orchestratorAgentOptions" :key="agent.id" :value="agent.id">{{ agent.name }}</option>
            </select>
          </label>
          <p v-if="isHeadless" class="field-hint">Runs in the background. Only agents that can be messaged are listed.</p>
          <label v-if="runsOrchestrator">
            Model
            <ModelField
              v-model="orchestratorModel"
              :agent="findAgent(agents, orchestratorAgentId || agentId)"
              :placeholder="inheritedModelLabel"
            />
          </label>
          <label v-if="runsOrchestrator">
            Machine
            <MachineSelect v-model="orchestratorMachine" />
          </label>
          <p v-if="splitsMachines" class="field-hint">On another machine than the ticket agents, messages may need Remote Control.</p>
        </section>
      </div>
      <section class="auto-run-sessions">
        <p class="eyebrow">{{ startsOrchestratorOnly ? 'Session' : 'Sessions' }}</p>
        <label>
          {{ sessionLead }}
          <span class="auto-run-shell">
            <select v-model="terminalId" aria-label="Shell">
              <option v-for="terminal in TERMINAL_TARGETS" :key="terminal.id" :value="terminal.id">
                {{ terminal.label }}
              </option>
              <option :value="HEADLESS_AUTO_RUN_ID">Headless</option>
            </select>
            {{ isHeadless ? 'in the background.' : 'tab.' }}
          </span>
        </label>
        <p v-if="!startsOrchestratorOnly" class="field-hint">{{ placementHint }}</p>
        <label v-if="offersTicketWindow" class="checkbox-label">
          <input
            type="checkbox"
            :checked="opensTicketsSeparately"
            :disabled="Boolean(fixedTicketWindow)"
            :aria-describedby="ticketWindowHintId"
            @change="changeSessionWindow('ticketsSeparate', $event)"
          />
          {{ ticketWindowLabel }}
        </label>
        <p v-if="fixedTicketWindow" id="auto-run-ticket-window-hint" class="field-hint">{{ fixedTicketWindow.hint }}</p>
        <p v-if="sharesTicketWindow && terminalWindowHint" id="auto-run-window-hint" class="field-hint">{{ terminalWindowHint }}</p>
        <label class="checkbox-label">
          <input
            type="checkbox"
            :checked="leadChecked"
            :disabled="leadLocked"
            aria-describedby="auto-run-lead-hint"
            @change="wantsLeadOrchestrator = ($event.target as HTMLInputElement).checked"
          />
          Start a Lead orchestrator
        </label>
        <p id="auto-run-lead-hint" class="field-hint">{{ leadHint }}</p>
        <div v-if="offersLeadWindow" class="auto-run-lead-window">
          <label class="checkbox-label">
            <input
              type="checkbox"
              :checked="sessionWindows.leadSeparate"
              :aria-describedby="windowHintIdWhen(sharesLeadWindow)"
              @change="changeSessionWindow('leadSeparate', $event)"
            />
            Open the Lead in a separate window from the orchestrator
          </label>
          <p v-if="sharesLeadWindow && !sharesTicketWindow && terminalWindowHint" id="auto-run-window-hint" class="field-hint">
            {{ terminalWindowHint }}
          </p>
        </div>
      </section>
      <div class="auto-run-launch-checks">
        <RemotePathField
          v-for="machineRef in remoteMachinesInRun"
          :key="machineRef"
          :project-path="projectPath"
          :machine-ref="machineRef"
        />
        <p v-if="remoteMachinesInRun.length" class="field-hint">A remote repo path that doesn't exist yet is cloned from origin first.</p>
        <p v-for="blocker in blockersOutsidePathFields" :key="blocker" class="field-hint field-error">{{ blocker }}</p>
        <p v-for="refusal in scriptRefusals" :key="refusal" class="field-hint field-error" role="alert">{{ refusal }}</p>
        <p v-if="needsOrchestratorAgent" id="auto-run-needs-orchestrator-agent" class="field-hint">Pick an orchestrator agent to start.</p>
      </div>
      <div class="modal-actions">
        <button class="secondary" @click="emit('close')">Cancel</button>
        <button
          :disabled="!canRun"
          :aria-describedby="needsOrchestratorAgent ? 'auto-run-needs-orchestrator-agent' : undefined"
          @click="confirm"
        >
          {{ heldTicketToRun ? 'Run anyway' : 'Run' }}
        </button>
      </div>
    </section>
  </div>
</template>
