<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'

import DefaultWorkflowStar from '@/components/DefaultWorkflowStar.vue'
import { ignoreHeldKey } from '@/components/ignoreHeldKey'
import { useDropdownMenu } from '@/components/useDropdownMenu'
import { activeWorkflow, boardWorkflows, workflowNameProblem } from '@/shared/projectTypes'
import { useProjectsStore } from '@/stores/projects'

const props = defineProps<{ projectPath: string }>()
const emit = defineEmits<{ manage: [] }>()

const store = useProjectsStore()
const board = computed(() => store.board(props.projectPath))
const workflows = computed(() => boardWorkflows(board.value))
const active = computed(() => activeWorkflow(board.value))

const { menuRoot, menuTrigger, isMenuOpen, toggleMenu, closeMenuToTrigger, closeOnFocusOut } = useDropdownMenu()
const nameInputRef = ref<HTMLInputElement | null>(null)
// Null while the popover lists workflows; a string while naming a new one.
const draftName = ref<string | null>(null)

const trimmedDraftName = computed(() => draftName.value?.trim() ?? '')
const draftProblem = computed(() => workflowNameProblem(trimmedDraftName.value, workflows.value))
const draftNameTaken = computed(() => Boolean(trimmedDraftName.value) && Boolean(draftProblem.value))

const triggerTitle = computed(() => `${active.value.name}\nSwitch, clone or manage workflows`)

watch(isMenuOpen, (isOpen) => {
  if (!isOpen) draftName.value = null
})

const select = async (workflowId: string) => {
  closeMenuToTrigger()
  await store.switchWorkflow(props.projectPath, workflowId)
}

const startDraft = async () => {
  draftName.value = ''
  await nextTick()
  nameInputRef.value?.focus()
}

const submitDraft = async () => {
  if (draftProblem.value) return
  const name = trimmedDraftName.value
  closeMenuToTrigger()
  await store.cloneWorkflow(props.projectPath, name)
}

const manage = () => {
  closeMenuToTrigger()
  emit('manage')
}
</script>

<template>
  <div ref="menuRoot" class="workflow-picker filter-menu" @focusout="closeOnFocusOut">
    <button
      ref="menuTrigger"
      type="button"
      class="filter-trigger"
      :title="triggerTitle"
      :aria-label="`Workflow: ${active.name}`"
      aria-haspopup="true"
      :aria-expanded="isMenuOpen"
      @keydown="ignoreHeldKey"
      @click="toggleMenu"
    >
      <strong>{{ active.name }}</strong>
      <svg class="workflow-caret" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
    </button>
    <div v-if="isMenuOpen" class="filter-popover workflow-menu" role="menu" aria-label="Workflows">
      <button
        v-for="workflow in workflows"
        :key="workflow.id"
        type="button"
        role="menuitemradio"
        data-menu-item
        class="theme-option"
        :class="{ selected: workflow.id === active.id }"
        :aria-checked="workflow.id === active.id"
        @keydown="ignoreHeldKey"
        @click="select(workflow.id)"
      >
        <span class="theme-name">
          <DefaultWorkflowStar :filled="workflow.id === board.defaultWorkflowId" />
          {{ workflow.name }}
        </span>
        <span v-if="workflow.id === active.id" class="theme-check">✓</span>
      </button>
      <hr class="workflow-divider" />
      <form v-if="draftName !== null" class="workflow-create" @submit.prevent="submitDraft">
        <input
          ref="nameInputRef"
          v-model="draftName"
          aria-label="Cloned workflow name"
          placeholder="Workflow name"
          :aria-invalid="draftNameTaken"
        />
        <button type="submit" :disabled="Boolean(draftProblem)" :title="draftProblem || 'Copy the current lanes into a new workflow'">
          Clone
        </button>
      </form>
      <button v-else type="button" role="menuitem" data-menu-item class="theme-option" @keydown="ignoreHeldKey" @click="startDraft">
        <span class="theme-name">Clone workflow</span>
      </button>
      <button type="button" role="menuitem" data-menu-item class="theme-option" @keydown="ignoreHeldKey" @click="manage">
        <span class="theme-name">Manage workflows</span>
      </button>
    </div>
  </div>
</template>
