<script setup lang="ts">
import { computed } from 'vue'
import PromptRulesEditor from '@/components/PromptRulesEditor.vue'
import PromptViewToggle from '@/components/PromptViewToggle.vue'
import { useSavedCopy } from '@/components/useSavedCopy'
import { leadPromptView } from '@/modalWidth'
import {
  DEFAULT_LEAD_ORCHESTRATOR_PROMPT,
  LEAD_ORCHESTRATOR_RUN_KEY,
  leadOrchestratorSavedPrompt,
  promptRules,
  rulesToPrompt
} from '@/shared/projectTypes'
import { useBoardContext } from './boardContext'
import HeadlessOrchestratorStatus from './HeadlessOrchestratorStatus.vue'
import LeadOrchestratorLaunchSettings from './LeadOrchestratorLaunchSettings.vue'

const { projectPath, store } = useBoardContext()
const editedBoardPath = projectPath.value
const editedBoard = computed(() => store.board(editedBoardPath))
const usesAppDefault = computed(() => !editedBoard.value.leadOrchestratorPrompt?.trim())

const isAppDefault = (prompt: string) => !prompt.trim() || prompt.trim() === DEFAULT_LEAD_ORCHESTRATOR_PROMPT

const { shown: shownPrompt, typed: typedPrompt, holdTyped, save, finishTyping } = useSavedCopy({
  readStored: () => leadOrchestratorSavedPrompt(editedBoard.value),
  writeStored: (prompt) => store.setLeadOrchestratorPrompt(editedBoardPath, isAppDefault(prompt) ? '' : prompt),
  asStored: (prompt) => (isAppDefault(prompt) ? DEFAULT_LEAD_ORCHESTRATOR_PROMPT : prompt)
})

const holdRulesDraft = (rulesPrompt: string) => {
  const shownAsRules = rulesToPrompt(promptRules(shownPrompt.value))
  const typingWasUndone = rulesPrompt === shownAsRules
  holdTyped(typingWasUndone ? shownPrompt.value : rulesPrompt)
}
</script>

<template>
  <div class="lead-orchestrator-settings">
    <p class="field-hint">
      One session per board, started from the Auto Run modal. It coordinates the lane orchestrators; this prompt says how.
      Synced with the board.
    </p>
    <div class="lead-orchestrator-prompt">
      <span class="lane-prompt-label-row">
        <span id="lead-orchestrator-prompt-label">Lead orchestrator prompt</span>
        <PromptViewToggle v-model="leadPromptView" label="Lead orchestrator prompt" @before-switch="finishTyping" />
      </span>
      <span class="field-hint">{{ usesAppDefault ? 'Uses the app default' : "This board's own prompt" }}</span>
      <PromptRulesEditor
        v-if="leadPromptView === 'rules'"
        :prompt="shownPrompt"
        label="Lead orchestrator prompt"
        :offers-global-rules="false"
        @save="save"
        @draft="holdRulesDraft"
        @focusout="finishTyping"
      />
      <textarea
        v-else
        :value="typedPrompt ?? shownPrompt"
        aria-labelledby="lead-orchestrator-prompt-label"
        class="agent-prompt orchestrator-prompt"
        spellcheck="false"
        @input="holdTyped(($event.target as HTMLTextAreaElement).value)"
        @blur="finishTyping"
      />
    </div>
    <p class="field-hint">
      Added at launch, not editable here: project path and name, DB path, lane list with each lane orchestrator's session,
      shell tab recipes, and the app's safety rules. Blank prompt → app default.
    </p>
    <button v-if="!usesAppDefault" type="button" class="secondary" @click="save('')">Reset to default</button>
    <HeadlessOrchestratorStatus :lane-id="LEAD_ORCHESTRATOR_RUN_KEY" />
    <LeadOrchestratorLaunchSettings />
  </div>
</template>

<style scoped>
.lead-orchestrator-settings,
.lead-orchestrator-prompt {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.lead-orchestrator-settings > p {
  margin: 0;
}

.lead-orchestrator-settings > button {
  align-self: flex-start;
}
</style>
