<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { ignoreHeldKey } from '@/components/ignoreHeldKey'
import { lockedControl } from '@/components/lockedAttributes'
import { phase999Api } from '@/services/phase999Api'
import {
  boardLanesWithUnassigned,
  dismissPromptProposal,
  laneRunner,
  laneUsesAppDefaultPrompt,
  plural,
  restorePromptProposals,
  type BoardPreferences,
  type LaneMarkdownKind,
  type LaneRunner,
  type SwimLane
} from '@/shared/projectTypes'
import {
  acceptAllPromptChanges,
  acceptPromptChange,
  dismissibleKeys,
  hasUnappliedChange,
  isProposalWaiting,
  promptChangeState,
  sortPromptProposals,
  type DiffLineKind,
  type PromptChange,
  type PromptChangeState,
  type PromptProposal,
  type PromptProposalFile
} from '@/shared/promptProposals'
import { useBoardContext } from './boardContext'

const COPIED_LABEL_MS = 2000
const PROMPT_LABELS: Record<LaneMarkdownKind, string> = { agent: 'Agent prompt', orchestrator: 'Orchestrator prompt' }
const RUNNER_LABELS: Record<LaneMarkdownKind, string> = { agent: 'Agent', orchestrator: 'Orchestrator' }
const IDLE_RUNNER_LABELS: Record<Exclude<LaneRunner, 'agent'>, string> = { script: 'Script', none: 'None' }
const OUTDATED_LABEL = '⚠ Written for an older version of this prompt'
const STATE_LABELS: Record<PromptChangeState['status'], string> = {
  ready: 'Can be accepted',
  applied: '✓ Applied',
  missing: OUTDATED_LABEL,
  repeated: OUTDATED_LABEL
}
const DIFF_SIGNS: Record<DiffLineKind, string> = { unchanged: ' ', removed: '−', added: '+' }
const SPOKEN_KINDS: Record<DiffLineKind, string> = { unchanged: '', removed: 'Removed: ', added: 'Added: ' }

const props = defineProps<{
  lane: SwimLane
  prompts: Record<LaneMarkdownKind, string>
  lockedReason?: string
  savePrompt: (kind: LaneMarkdownKind, prompt: string) => Promise<boolean>
}>()

const { projectPath, board, preferences, savePreferences } = useBoardContext()

const files = ref<PromptProposalFile[]>([])
onMounted(async () => {
  try {
    files.value = await phase999Api.promptProposals(projectPath.value)
  } catch (error) {
    console.warn('Could not read prompt proposals', error)
  }
})

const knownLaneIds = computed(() => boardLanesWithUnassigned(board.value).map((lane) => lane.id))
const sortedProposals = computed(() => sortPromptProposals(files.value, knownLaneIds.value))
const dismissedKeys = computed(() => preferences.value.dismissedPromptProposals ?? [])
const unappliedProposals = computed(() =>
  sortedProposals.value.proposals.filter(
    (proposal) => proposal.laneId === props.lane.id && hasUnappliedChange(proposal, props.prompts[proposal.kind])
  )
)
const dismissedProposals = computed(() => unappliedProposals.value.filter(({ key }) => dismissedKeys.value.includes(key)))
const unusableFiles = computed(() => sortedProposals.value.unusable.filter(({ key }) => !dismissedKeys.value.includes(key)))

const notesFor = (kind: LaneMarkdownKind, readyCount: number) => {
  const notes: string[] = []
  const wouldLeaveAppDefault = kind === 'orchestrator' && readyCount > 0 && laneUsesAppDefaultPrompt(props.lane)
  if (wouldLeaveAppDefault) {
    notes.push('This lane uses the app default. Accepting gives it its own copy, which stops following the app default.')
  }
  const runner = laneRunner(props.lane, kind)
  if (runner !== 'agent') {
    notes.push(`This lane's ${RUNNER_LABELS[kind]} is set to ${IDLE_RUNNER_LABELS[runner]}, so nothing uses this prompt now.`)
  }
  return notes
}

const outdatedReason = (state: PromptChangeState) => {
  if (state.status === 'missing') return "Its old lines aren't in the prompt."
  if (state.status !== 'repeated') return ''
  return `Its old lines appear ${state.count} times in the prompt, so it isn't clear which to change.`
}

const shownProposals = computed(() =>
  unappliedProposals.value
    .filter((proposal) => isProposalWaiting(proposal, props.prompts[proposal.kind], dismissedKeys.value))
    .map((proposal) => {
      const changes = proposal.changes.map((change, index) => ({
        change,
        key: `${proposal.key}:${index}`,
        position: proposal.changes.length > 1 ? `Change ${index + 1} of ${proposal.changes.length} · ` : '',
        state: promptChangeState(change, props.prompts[proposal.kind])
      }))
      const readyCount = changes.filter(({ state }) => state.status === 'ready').length
      return { proposal, changes, readyCount, notes: notesFor(proposal.kind, readyCount) }
    })
)

const hasContent = computed(() =>
  Boolean(result.value || shownProposals.value.length || unusableFiles.value.length || dismissedProposals.value.length)
)

const proposalsRoot = ref<HTMLElement | null>(null)
const resultLine = ref<HTMLElement | null>(null)
const result = ref('')
const showResult = async (message: string) => {
  result.value = message
  await nextTick()
  resultLine.value?.focus()
}

const showSaveFailure = (proposal: PromptProposal) =>
  showResult(`Couldn't save the change from #${proposal.ticketNumber}. The prompt wasn't changed.`)

const isRepeatedClick = (event: MouseEvent) => event.detail > 1

const acceptChange = async (proposal: PromptProposal, change: PromptChange, event: MouseEvent) => {
  if (isRepeatedClick(event)) return
  const acceptButton = event.currentTarget as HTMLElement
  const changeLabel = acceptButton.previousElementSibling as HTMLElement
  const acceptedPrompt = acceptPromptChange(change, props.prompts[proposal.kind])
  if (acceptedPrompt !== null) {
    const saved = await props.savePrompt(proposal.kind, acceptedPrompt)
    if (!saved) return showSaveFailure(proposal)
  }
  const isFinished = acceptedPrompt !== null && !hasUnappliedChange(proposal, acceptedPrompt)
  if (isFinished) {
    const promptLabel = PROMPT_LABELS[proposal.kind]
    return showResult(`Accepted the change from #${proposal.ticketNumber} in the ${promptLabel}. Cancel undoes it.`)
  }
  result.value = ''
  await nextTick()
  changeLabel.focus()
}

const outdatedSentence = (count: number) => {
  if (count === 0) return ''
  const wereWritten = count === 1 ? 'was written' : 'were written'
  const werentChanged = count === 1 ? "wasn't" : "weren't"
  return ` ${count} ${wereWritten} for an older version and ${werentChanged} changed.`
}

const acceptAll = async (proposal: PromptProposal, event: MouseEvent) => {
  if (isRepeatedClick(event)) return
  const { prompt, acceptedCount } = acceptAllPromptChanges(proposal.changes, props.prompts[proposal.kind])
  const saved = await props.savePrompt(proposal.kind, prompt)
  if (!saved) return showSaveFailure(proposal)
  const outdatedCount = proposal.changes.filter((change) => outdatedReason(promptChangeState(change, prompt))).length
  const accepted = `Accepted ${plural(acceptedCount, 'change')} from #${proposal.ticketNumber} in the ${PROMPT_LABELS[proposal.kind]}.`
  const undo = acceptedCount === 1 ? ' Cancel undoes it.' : ' Cancel undoes them.'
  return showResult(`${accepted}${undo}${outdatedSentence(outdatedCount)}`)
}

let latestPreferencesSave: Promise<unknown> = Promise.resolve()
const savePreferencesInTurn = (change: (current: BoardPreferences) => BoardPreferences) => {
  const save = latestPreferencesSave.then(() => savePreferences(change(preferences.value)))
  latestPreferencesSave = save.catch(() => undefined)
  return save
}

const dismiss = async (dismissedKey: string, message: string) => {
  const existingKeys = files.value.flatMap(dismissibleKeys)
  const saved = await savePreferencesInTurn((current) => dismissPromptProposal(current, dismissedKey, existingKeys))
  if (saved) await showResult(message)
}

const dismissProposal = (proposal: PromptProposal, event: MouseEvent) => {
  if (isRepeatedClick(event)) return
  const hasAppliedChange = proposal.changes.some(
    (change) => promptChangeState(change, props.prompts[proposal.kind]).status === 'applied'
  )
  const outcome = hasAppliedChange ? 'Changes you accepted stay.' : "The prompt wasn't changed."
  return dismiss(proposal.key, `Dismissed the change from #${proposal.ticketNumber}. ${outcome}`)
}

const dismissFile = (key: string, fileName: string, event: MouseEvent) => {
  if (isRepeatedClick(event)) return
  return dismiss(key, `Dismissed ${fileName}. It's reported again if the file changes.`)
}

const showDismissed = async () => {
  const restoredKeys = dismissedProposals.value.map(({ key }) => key)
  const saved = await savePreferencesInTurn((current) => restorePromptProposals(current, restoredKeys))
  if (!saved) return
  result.value = ''
  await nextTick()
  const firstRestoredIndex = shownProposals.value.findIndex(({ proposal }) => restoredKeys.includes(proposal.key))
  proposalsRoot.value?.querySelectorAll<HTMLElement>('.prompt-proposal > summary')[firstRestoredIndex]?.focus()
}

const copyOutcomes = ref<Record<string, 'copied' | 'failed' | undefined>>({})
const copyNewText = async (changeKey: string, change: PromptChange) => {
  try {
    await navigator.clipboard.writeText(change.newLines.join('\n'))
  } catch {
    copyOutcomes.value[changeKey] = 'failed'
    return
  }
  copyOutcomes.value[changeKey] = 'copied'
  setTimeout(() => delete copyOutcomes.value[changeKey], COPIED_LABEL_MS)
}
</script>

<template>
  <div v-if="hasContent" ref="proposalsRoot" class="prompt-proposals">
    <p v-if="result" ref="resultLine" role="status" tabindex="-1">{{ result }}</p>

    <details v-for="{ proposal, changes, readyCount, notes } in shownProposals" :key="proposal.key" class="prompt-proposal" open>
      <summary>
        <span class="prompt-proposal-title">Prompt change proposed by #{{ proposal.ticketNumber }}</span>
        <span class="prompt-proposal-target">{{ PROMPT_LABELS[proposal.kind] }}</span>
      </summary>
      <div class="prompt-proposal-body">
        <p v-if="proposal.reason" class="prompt-proposal-reason">{{ proposal.reason }}</p>
        <div v-if="notes.length" class="prompt-proposal-notes">
          <p v-for="note in notes" :key="note">{{ note }}</p>
        </div>
        <div v-for="{ change, key, position, state } in changes" :key="key" class="prompt-change">
          <div class="prompt-change-heading">
            <span tabindex="-1">{{ position }}<span class="prompt-change-state">{{ STATE_LABELS[state.status] }}</span></span>
            <button
              v-if="state.status === 'ready'"
              type="button"
              class="secondary"
              v-bind="lockedControl(lockedReason)"
              @keydown="ignoreHeldKey"
              @click="acceptChange(proposal, change, $event)"
            >
              Accept
            </button>
            <button v-else-if="state.status !== 'applied'" type="button" class="secondary" @click="copyNewText(key, change)">
              {{ copyOutcomes[key] === 'copied' ? 'Copied' : 'Copy new text' }}
            </button>
          </div>
          <p v-if="copyOutcomes[key] === 'failed'" role="alert">Couldn't copy. Select the text instead.</p>
          <p v-if="outdatedReason(state)">{{ outdatedReason(state) }}</p>
          <div v-if="state.status !== 'applied'" class="prompt-diff">
            <div
              v-for="(line, lineIndex) in change.lines"
              :key="lineIndex"
              class="prompt-diff-line"
              :class="`is-${line.kind}`"
              :data-sign="DIFF_SIGNS[line.kind]"
            >
              <span><span v-if="SPOKEN_KINDS[line.kind]" class="prompt-diff-spoken">{{ SPOKEN_KINDS[line.kind] }}</span>{{ line.text }}</span>
            </div>
          </div>
        </div>
        <div class="prompt-proposal-actions">
          <button type="button" class="secondary" @keydown="ignoreHeldKey" @click="dismissProposal(proposal, $event)">Dismiss</button>
          <button
            v-if="readyCount > 1"
            type="button"
            class="secondary"
            v-bind="lockedControl(lockedReason)"
            @keydown="ignoreHeldKey"
            @click="acceptAll(proposal, $event)"
          >
            Accept all {{ readyCount }}
          </button>
        </div>
      </div>
    </details>

    <details v-if="unusableFiles.length" class="prompt-proposals-unusable">
      <summary>{{ plural(unusableFiles.length, 'proposal file') }} can't be used</summary>
      <ul>
        <li v-for="{ key, fileName, problem } in unusableFiles" :key="key">
          <div>
            <code>{{ fileName }}</code>
            <p>{{ problem }}</p>
          </div>
          <button
            type="button"
            class="secondary"
            :aria-label="`Dismiss ${fileName}`"
            @keydown="ignoreHeldKey"
            @click="dismissFile(key, fileName, $event)"
          >
            Dismiss
          </button>
        </li>
      </ul>
    </details>

    <button v-if="dismissedProposals.length" type="button" class="secondary prompt-proposals-restore" @click="showDismissed">
      Show {{ dismissedProposals.length }} dismissed
    </button>
  </div>
</template>
