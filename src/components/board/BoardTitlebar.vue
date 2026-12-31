<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import OfflineBadge from '@/components/OfflineBadge.vue'
import OpenInPicker from '@/components/OpenInPicker.vue'
import SupportButton from '@/components/SupportButton.vue'
import TitlebarOverflow, { TITLEBAR_OVERFLOW_MENU } from '@/components/TitlebarOverflow.vue'
import { lockedControl } from '@/components/lockedAttributes'
import WorkflowPicker from '@/components/WorkflowPicker.vue'
import { phase999Api } from '@/services/phase999Api'
import { useBoardContext } from './boardContext'

const props = defineProps<{ projectTitle: string; githubUrl?: string; pullingIssues: boolean; openQuestionCount: number }>()
const emit = defineEmits<{ newTicket: []; newLane: []; toggleSettings: []; pullIssues: []; openTab: []; questions: [] }>()

const router = useRouter()
const { store, openInStore, projectPath, activeWorkflowLockedReason } = useBoardContext()
const actionsCollapsed = ref(false)

const showsOpenTab = phase999Api.canFocusTerminalTab()
const openTabButton = ref<HTMLButtonElement | null>(null)
const overflowMenu = ref<InstanceType<typeof TitlebarOverflow> | null>(null)
const focusOpenTab = () => (actionsCollapsed.value ? overflowMenu.value?.focus() : openTabButton.value?.focus())
const questionsButton = ref<HTMLButtonElement | null>(null)
const focusQuestions = () => questionsButton.value?.focus()
const questionsLabel = computed(() => (props.openQuestionCount > 0 ? `Questions, ${props.openQuestionCount} open` : 'Questions'))
defineExpose({ focusOpenTab, focusQuestions })
</script>

<template>
  <header class="titlebar" :class="{ 'is-collapsed': actionsCollapsed }">
    <div class="titlebar-lead">
      <div class="titlebar-actions">
        <button class="secondary" title="Back to projects" @click="router.push('/')">← Projects</button>
      </div>
      <span class="titlebar-title">{{ projectTitle }}</span>
      <div class="titlebar-actions">
        <Teleport :to="TITLEBAR_OVERFLOW_MENU" :disabled="!actionsCollapsed" defer>
          <OpenInPicker />
          <button
            class="secondary"
            :title="`Open in ${openInStore.selectedTarget.label}`"
            @click="store.openIn(projectPath, openInStore.selectedId)"
          >
            ⌁ Open
          </button>
        </Teleport>
      </div>
    </div>
    <div class="titlebar-actions">
      <OfflineBadge />
      <WorkflowPicker :project-path="projectPath" />
      <button
        class="secondary"
        title="What you want to build"
        @click="emit('newTicket')"
      >
        + Ticket
      </button>
      <button
        ref="questionsButton"
        class="secondary questions-button"
        title="Questions your agents asked, and your answers"
        :aria-label="questionsLabel"
        @click="emit('questions')"
      >
        Questions <span v-if="openQuestionCount > 0" class="questions-count">{{ openQuestionCount }}</span>
      </button>
      <Teleport :to="TITLEBAR_OVERFLOW_MENU" :disabled="!actionsCollapsed" defer>
        <button
          v-if="showsOpenTab"
          ref="openTabButton"
          class="secondary"
          title="See and jump to this project's running agent tabs"
          @click="emit('openTab')"
        >
          <span class="open-tab-glyph" aria-hidden="true">&gt;_</span> Open Tab
        </button>
        <button
          class="secondary"
          :disabled="!githubUrl || pullingIssues"
          :title="
            !githubUrl
              ? 'This project has no linked GitHub repository'
              : 'Import open GitHub issues as tickets'
          "
          @click="emit('pullIssues')"
        >
          {{ pullingIssues ? 'Pulling…' : '⇣ Pull issues' }}
        </button>
        <button class="secondary" title="Create swim lane" v-bind="lockedControl(activeWorkflowLockedReason)" @click="emit('newLane')">+ Swim lane</button>
        <SupportButton />
      </Teleport>
      <button class="secondary" title="Settings" @click="emit('toggleSettings')">⚙ Settings</button>
      <TitlebarOverflow ref="overflowMenu" v-model:collapsed="actionsCollapsed" />
    </div>
  </header>
</template>
