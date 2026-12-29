<script setup lang="ts">
import { computed } from 'vue'
import ConfirmDeleteModal from '@/components/board/ConfirmDeleteModal.vue'
import type { OpenTabClose } from '@/components/openTabClose'
import { closeQuestion } from '@/components/openTabCloseText'
import { useMachinesStore } from '@/stores/machines'

const props = defineProps<{ tabClose: OpenTabClose; projectName?: string }>()

const machines = useMachinesStore()

const question = computed(() => {
  const pending = props.tabClose.pending
  if (!pending) return null
  const { session, isRunOver, isResumable } = pending
  const machineLabel = session.machineRef && machines.labelOf(session.machineRef)
  return closeQuestion(session, isRunOver, isResumable, props.projectName, machineLabel)
})
</script>

<template>
  <ConfirmDeleteModal
    v-if="question"
    :eyebrow="question.action"
    question-id="close-agent-question"
    :confirm-label="question.action"
    @cancel="tabClose.cancel()"
    @confirm="tabClose.confirm()"
  >
    <p id="close-agent-question">{{ question.question }}</p>
    <p class="field-hint">{{ question.detail }}</p>
  </ConfirmDeleteModal>
</template>
