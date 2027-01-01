<script setup lang="ts">
import PromptRulesEditor from '@/components/PromptRulesEditor.vue'
import { useSavedCopy } from '@/components/useSavedCopy'
import { promptRules, rulesToPrompt } from '@/shared/projectTypes'
import { useBoardContext } from './boardContext'

const { projectPath, store } = useBoardContext()
const editedBoardPath = projectPath.value

const { shown: shownList, holdTyped, save, finishTyping } = useSavedCopy({
  readStored: () => rulesToPrompt(store.board(editedBoardPath).standingAnswers ?? []),
  writeStored: (list) => store.setStandingAnswers(editedBoardPath, promptRules(list))
})
</script>

<template>
  <div class="standing-answers">
    <p class="eyebrow">Standing answers</p>
    <p class="field-hint">
      Things you've already decided for this board. Every ticket agent, lane orchestrator and Lead orchestrator acts on them
      instead of asking you. Write the question or action, then your answer.
    </p>
    <PromptRulesEditor
      :prompt="shownList"
      label="Standing"
      noun="answer"
      new-rule-label="New standing answer"
      empty-text="No standing answers yet. Agents ask you each time."
      placeholder="e.g. Delete merged local branches and worktrees: yes"
      single-line
      :offers-global-rules="false"
      @save="save"
      @draft="holdTyped"
      @focusout="finishTyping"
    />
    <p class="field-hint">
      Changes reach agents started from now on. Agents already running keep the answers they started with.
    </p>
  </div>
</template>

<style scoped>
.standing-answers {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.standing-answers :deep(p) {
  margin: 0;
}

.standing-answers .field-hint {
  max-width: 65ch;
}

.standing-answers :deep(.prompt-rules .graph-rule textarea) {
  min-height: 0;
}

.standing-answers :deep(.graph-rule-controls) {
  --rule-control-height: 40px;
}
</style>
