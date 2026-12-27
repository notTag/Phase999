<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'

import { formatDateTime } from '@/components/board/boardFormat'
import InfoTip from '@/components/InfoTip.vue'
import LockIcon from '@/components/icons/LockIcon.vue'
import TrashIcon from '@/components/icons/TrashIcon.vue'
import RepublishChoiceDialog from '@/components/RepublishChoiceDialog.vue'
import DefaultWorkflowStar from '@/components/DefaultWorkflowStar.vue'
import { useRowConfirm } from '@/components/rowConfirm'
import SwimlaneStoreSection from '@/components/SwimlaneStoreSection.vue'
import WorkflowHistoryList from '@/components/WorkflowHistoryList.vue'
import WorkflowStoreSection from '@/components/WorkflowStoreSection.vue'
import {
  activeWorkflow,
  boardWorkflows,
  LAST_WORKFLOW_MESSAGE,
  UNASSIGNED_LANE_NAME,
  workflowAfterDeleting,
  workflowBlockedTitle,
  workflowLockedReason,
  workflowNameProblem,
  workflowTicketCount,
  type PublishMode,
  type WorkflowStoreVersion,
  type WorkflowSummary
} from '@/shared/projectTypes'
import { useProjectsStore } from '@/stores/projects'

type DraftAction = 'create' | 'clone'

const props = defineProps<{ projectPath: string }>()

const store = useProjectsStore()
const board = computed(() => store.board(props.projectPath))
const isDefaultWorkflow = (workflowId: string) => workflowId === board.value.defaultWorkflowId
const toggleDefaultWorkflow = (workflowId: string) =>
  store.setDefaultWorkflow(props.projectPath, isDefaultWorkflow(workflowId) ? null : workflowId)
const workflows = computed(() => boardWorkflows(board.value))
const active = computed(() => activeWorkflow(board.value))
const runningItems = computed(() => store.boardRunningItems(props.projectPath))
const agentsRunning = computed(() => runningItems.value.length > 0)

const WORKFLOWS_INFO =
  'A workflow is a named set of swimlanes (with their agent prompts) for this board. Switch between them to change how tickets flow. ' +
  'Publish shares a workflow with every project. Any project that has it can Republish its edits, and the others pick them up the next time they open it.'

const ACTION_TITLES: Record<DraftAction, string> = {
  create: 'Make a new workflow with no lanes, without switching to it',
  clone: 'Copy the current lanes into a new workflow, without switching to it'
}

const listRef = ref<HTMLUListElement | null>(null)
onMounted(() => listRef.value?.querySelector('button')?.focus())
watch(
  [() => props.projectPath, () => store.loaded],
  ([projectPath, loaded]) => {
    if (loaded && !board.value.workflows?.length) void store.ensureWorkflow(projectPath)
  },
  { immediate: true }
)

const nameInputRef = ref<HTMLInputElement | null>(null)
const draftAction = ref<DraftAction | null>(null)
const draftName = ref('')
const draftProblem = computed(() => workflowNameProblem(draftName.value, workflows.value))
const draftNameTaken = computed(() => Boolean(draftName.value.trim()) && Boolean(draftProblem.value))

const newWorkflowId = ref<string | null>(null)
const isNewWorkflow = (workflowId: string) => workflowId === newWorkflowId.value

const workflowTitle = (workflowId: string) => {
  if (workflowId === active.value.id) return 'Active workflow'
  return 'Switch to this workflow'
}

const ticketCounts = computed(
  () => new Map(workflows.value.map((workflow) => [workflow.id, workflowTicketCount(board.value, workflow)]))
)
const ticketCountOf = (workflowId: string) => ticketCounts.value.get(workflowId) ?? 0

const publishLabel = (workflow: WorkflowSummary) => (workflow.storeEntryId ? 'Republish' : 'Publish')

const publishBlockedReason = (workflow: WorkflowSummary): string => {
  if (workflow.lanes.length === 0) return 'Add lanes before publishing'
  if (workflow.updatePending) {
    return `The store has a newer version (${formatDateTime(workflow.publishedAt ?? '')}). Get the update first.`
  }
  return ''
}

const PUBLISH_TITLE = 'Publishing makes this workflow available to all projects.'
const publishTitle = computed(() => publishBlockedReason(active.value) || PUBLISH_TITLE)

const republishingWorkflow = ref<WorkflowSummary | null>(null)

const sendPublish = async (workflow: WorkflowSummary, mode: PublishMode) => {
  if (publishBlockedReason(workflow)) return
  await store.publishWorkflow(props.projectPath, workflow.id, mode)
}

const publish = async (workflow: WorkflowSummary) => {
  if (publishBlockedReason(workflow)) return
  if (workflow.storeEntryId) republishingWorkflow.value = workflow
  else await sendPublish(workflow, 'overwrite')
}

const chooseRepublish = async (mode: PublishMode) => {
  const workflow = republishingWorkflow.value
  republishingWorkflow.value = null
  if (workflow) await sendPublish(workflow, mode)
}

const GET_UPDATE_TITLE = "Replace this board's lanes and prompts with the store version. Local edits to this workflow are lost."
const getUpdateBlockedReason = (workflow: WorkflowSummary): string => {
  if (workflow.locked) return workflowLockedReason(workflow)
  return agentsRunning.value ? workflowBlockedTitle('Get update', runningItems.value) : ''
}
const { pending: pendingRowConfirm, start: startRowConfirm, cancel: cancelRowConfirm, pendingActionOf } = useRowConfirm()
const updateConfirmRef = ref<HTMLButtonElement[]>([])

const askToGetUpdate = async (workflow: WorkflowSummary) => {
  startRowConfirm(workflow.id, 'update')
  await nextTick()
  updateConfirmRef.value[0]?.focus()
}

const getUpdate = async (workflow: WorkflowSummary) => {
  cancelRowConfirm()
  if (getUpdateBlockedReason(workflow)) return
  await store.getWorkflowUpdate(props.projectPath, workflow.id)
}

const historyWorkflowId = ref<string | null>(null)
const historyVersions = ref<WorkflowStoreVersion[]>([])
const historyWorkflow = computed(() => workflows.value.find((workflow) => workflow.id === historyWorkflowId.value))

const historyTitle = (workflow: WorkflowSummary) =>
  workflow.storeEntryId ? 'Show every published version of this workflow' : 'Publish this workflow to start its history'

const openHistoryEntryId = () => historyWorkflow.value?.storeEntryId

const loadHistory = async () => {
  const entryId = openHistoryEntryId()
  if (!entryId) return
  const versions = await store.listWorkflowStoreHistory(entryId)
  if (openHistoryEntryId() === entryId) historyVersions.value = versions
}

const scrollHistoryIntoView = async () => {
  await nextTick()
  listRef.value?.querySelector('.workflow-history-row')?.scrollIntoView({ block: 'nearest' })
}

const closeHistory = () => {
  historyWorkflowId.value = null
  historyVersions.value = []
}

const toggleHistory = (workflow: WorkflowSummary) => {
  const isOpen = historyWorkflowId.value === workflow.id
  historyWorkflowId.value = isOpen ? null : workflow.id
  historyVersions.value = []
}

watch([historyWorkflowId, () => historyWorkflow.value?.publishedAt], async ([openId], [previousOpenId]) => {
  await loadHistory()
  const justOpened = openId !== null && openId !== previousOpenId
  if (justOpened) await scrollHistoryIntoView()
})
watch(() => active.value.id, closeHistory)

const deleteConfirmRef = ref<HTMLButtonElement[]>([])

const ticketsSentence = (ticketCount: number) => {
  if (ticketCount === 0) return 'No tickets sit in its swimlanes.'
  const ticketNoun = ticketCount === 1 ? 'ticket sits' : 'tickets sit'
  return (
    `${ticketCount} ${ticketNoun} in its swimlanes. ` +
    `Those in swimlanes no other workflow has will appear in the "${UNASSIGNED_LANE_NAME}" swimlane after deletion, ` +
    'and finished ones will count as open again. Tickets in shared swimlanes stay where they are.'
  )
}

const deleteBlockedReason = (workflow: WorkflowSummary): string => {
  if (workflows.value.length === 1) return LAST_WORKFLOW_MESSAGE
  if (workflow.locked) return 'Unlock this workflow to delete it'
  return agentsRunning.value ? workflowBlockedTitle('Deleting a workflow', runningItems.value) : ''
}

const deleteTitle = (workflow: WorkflowSummary) => {
  const blockedReason = deleteBlockedReason(workflow)
  if (blockedReason) return blockedReason
  const fallbackWorkflow = workflowAfterDeleting(workflows.value, workflow.id, board.value.defaultWorkflowId)
  const fallbackSentence =
    workflow.id === active.value.id ? ` The board switches to ${fallbackWorkflow?.name} first.` : ''
  return `You are deleting ${workflow.name}. ${ticketsSentence(ticketCountOf(workflow.id))}${fallbackSentence}`
}

const askToDelete = async (workflow: WorkflowSummary) => {
  startRowConfirm(workflow.id, 'delete')
  await nextTick()
  deleteConfirmRef.value[0]?.focus()
}

const deleteWorkflow = async (workflow: WorkflowSummary) => {
  cancelRowConfirm()
  if (deleteBlockedReason(workflow)) return
  await store.deleteWorkflow(props.projectPath, workflow.id)
}

const renameInputRef = ref<HTMLInputElement[]>([])
const renamingWorkflowId = ref<string | null>(null)
const renameDraft = ref('')
const renameProblem = computed(() => {
  const otherWorkflows = workflows.value.filter((workflow) => workflow.id !== renamingWorkflowId.value)
  return workflowNameProblem(renameDraft.value, otherWorkflows)
})

const startRename = async (workflow: WorkflowSummary) => {
  cancelRowConfirm()
  draftAction.value = null
  renamingWorkflowId.value = workflow.id
  renameDraft.value = workflow.name
  await nextTick()
  const [renameInput] = renameInputRef.value
  renameInput?.focus()
  renameInput?.select()
}

const cancelRename = () => {
  renamingWorkflowId.value = null
}

const cancelRenameOnFocusLeave = (event: FocusEvent) => {
  const renameForm = event.currentTarget as HTMLElement
  const focusStaysInForm = renameForm.contains(event.relatedTarget as Node | null)
  if (!focusStaysInForm) cancelRename()
}

const commitRename = async (workflow: WorkflowSummary) => {
  if (renameProblem.value) return
  const newName = renameDraft.value.trim()
  cancelRename()
  if (newName === workflow.name) return
  await store.renameWorkflow(props.projectPath, workflow.id, newName)
}

const LOCK_TITLE = "Lock this workflow so it can't be renamed, edited or deleted"
const UNLOCK_TITLE = 'Locked. Click to unlock.'
const toggleLock = (workflow: WorkflowSummary) =>
  store.setWorkflowLocked(props.projectPath, workflow.id, !workflow.locked)

const isLocked = (workflowId: string | undefined) =>
  workflows.value.some((workflow) => workflow.id === workflowId && workflow.locked)

watch(workflows, () => {
  if (isLocked(renamingWorkflowId.value ?? undefined)) cancelRename()
  if (isLocked(pendingRowConfirm.value?.rowId)) cancelRowConfirm()
})

const select = async (workflowId: string) => {
  if (workflowId === active.value.id) return
  await store.switchWorkflow(props.projectPath, workflowId)
}

const startDraft = async (action: DraftAction) => {
  draftAction.value = action
  draftName.value = ''
  await nextTick()
  nameInputRef.value?.focus()
}

const submitDraft = async () => {
  const action = draftAction.value
  if (!action || draftProblem.value) return
  const name = draftName.value.trim()
  draftAction.value = null
  const added =
    action === 'create'
      ? await store.createEmptyWorkflow(props.projectPath, name)
      : await store.cloneWorkflow(props.projectPath, name)
  if (!added) return
  newWorkflowId.value = workflows.value.find((workflow) => workflow.name === name)?.id ?? null
  await nextTick()
  listRef.value?.querySelector<HTMLElement>('.new-workflow')?.focus()
}
</script>

<template>
  <section class="workflows-settings" aria-labelledby="workflows-settings-title">
    <h2 id="workflows-settings-title">Workflows <InfoTip :text="WORKFLOWS_INFO" /></h2>
    <ul ref="listRef" class="workflows-list" aria-label="Workflows">
      <template v-for="workflow in workflows" :key="workflow.id">
        <li class="workflow-row">
          <button
            type="button"
            class="default-star-toggle"
            :aria-pressed="isDefaultWorkflow(workflow.id)"
            :aria-label="isDefaultWorkflow(workflow.id) ? `Clear default (${workflow.name})` : `Set ${workflow.name} as default`"
            :title="isDefaultWorkflow(workflow.id) ? 'Stop opening the board on this workflow' : 'Open the board on this workflow'"
            @click="toggleDefaultWorkflow(workflow.id)"
          >
            <DefaultWorkflowStar :filled="isDefaultWorkflow(workflow.id)" />
          </button>
          <form
            v-if="renamingWorkflowId === workflow.id"
            class="workflow-rename"
            @submit.prevent="commitRename(workflow)"
            @focusout="cancelRenameOnFocusLeave"
            @keydown.escape.stop="cancelRename"
          >
            <input
              ref="renameInputRef"
              v-model="renameDraft"
              :aria-label="`New name for ${workflow.name}`"
              :aria-invalid="Boolean(renameProblem)"
            />
            <button
              type="submit"
              class="secondary workflow-row-button"
              :aria-label="`Confirm rename ${workflow.name}`"
              :title="renameProblem || `Rename ${workflow.name}`"
              :disabled="Boolean(renameProblem)"
            >
              ✓
            </button>
          </form>
          <button
            v-else
            type="button"
            class="theme-option"
            :class="{ selected: workflow.id === active.id, 'new-workflow': isNewWorkflow(workflow.id) }"
            :aria-current="workflow.id === active.id"
            :title="workflowTitle(workflow.id)"
            @click="select(workflow.id)"
          >
            <span class="theme-name">
              {{ workflow.name }}<span v-if="workflow.displayNumber" class="workflow-number">#{{ workflow.displayNumber }}</span>
              <span v-if="isNewWorkflow(workflow.id)" class="new-workflow-pill">New</span>
            </span>
            <span v-if="ticketCountOf(workflow.id) > 0" class="workflow-ticket-count">{{ ticketCountOf(workflow.id) }}</span>
            <span v-if="workflow.id === active.id" class="theme-check">✓</span>
          </button>
          <button
            type="button"
            class="secondary workflow-row-button workflow-row-icon workflow-lock"
            :aria-pressed="Boolean(workflow.locked)"
            :aria-label="`${workflow.locked ? 'Unlock' : 'Lock'} ${workflow.name}`"
            :title="workflow.locked ? UNLOCK_TITLE : LOCK_TITLE"
            @click="toggleLock(workflow)"
          >
            <LockIcon :locked="Boolean(workflow.locked)" />
          </button>
          <div class="workflow-row-actions">
            <template v-if="workflow.updatePending">
              <button
                v-if="pendingActionOf(workflow.id) === 'update'"
                ref="updateConfirmRef"
                type="button"
                class="secondary danger workflow-row-button"
                :aria-label="`Confirm get update for ${workflow.name}`"
                :title="getUpdateBlockedReason(workflow) || GET_UPDATE_TITLE"
                :disabled="Boolean(getUpdateBlockedReason(workflow))"
                @click="getUpdate(workflow)"
                @blur="cancelRowConfirm"
                @keydown.escape.stop="cancelRowConfirm"
              >
                ✓
              </button>
              <button
                v-else
                type="button"
                class="secondary danger workflow-row-button"
                :aria-label="`Get update for ${workflow.name}`"
                :title="getUpdateBlockedReason(workflow) || GET_UPDATE_TITLE"
                :disabled="Boolean(getUpdateBlockedReason(workflow))"
                @click="askToGetUpdate(workflow)"
              >
                Get update
              </button>
            </template>
            <button
              v-if="pendingActionOf(workflow.id) === 'delete'"
              ref="deleteConfirmRef"
              type="button"
              class="secondary danger workflow-row-button workflow-row-icon"
              :aria-label="`Confirm delete ${workflow.name}`"
              :title="deleteTitle(workflow)"
              :disabled="Boolean(deleteBlockedReason(workflow))"
              @click="deleteWorkflow(workflow)"
              @blur="cancelRowConfirm"
              @keydown.escape.stop="cancelRowConfirm"
            >
              ✓
            </button>
            <button
              v-else
              type="button"
              class="secondary danger workflow-row-button workflow-row-icon"
              :aria-label="`Delete ${workflow.name}`"
              :title="deleteTitle(workflow)"
              :disabled="Boolean(deleteBlockedReason(workflow))"
              @click="askToDelete(workflow)"
            >
              <TrashIcon />
            </button>
          </div>
        </li>
        <li v-if="historyWorkflowId === workflow.id && workflow.storeEntryId" class="workflow-history-row">
          <WorkflowHistoryList :project-path="projectPath" :workflow="workflow" :versions="historyVersions" />
        </li>
      </template>
    </ul>
    <form v-if="draftAction" class="workflow-create" @submit.prevent="submitDraft">
      <input
        ref="nameInputRef"
        v-model="draftName"
        :aria-label="draftAction === 'create' ? 'New workflow name' : 'Cloned workflow name'"
        placeholder="Workflow name"
        :aria-invalid="draftNameTaken"
      />
      <button type="submit" :disabled="Boolean(draftProblem)" :title="draftProblem || ACTION_TITLES[draftAction]">
        {{ draftAction === 'create' ? 'Create' : 'Clone' }}
      </button>
      <button type="button" class="secondary" @click="draftAction = null">Cancel</button>
    </form>
    <div v-else class="workflow-actions">
      <button
        type="button"
        class="image-dropzone create-tile"
        :title="ACTION_TITLES.create"
        @click="startDraft('create')"
      >
        Create
      </button>
      <button
        type="button"
        class="image-dropzone create-tile"
        :aria-label="`${publishLabel(active)} ${active.name}`"
        :title="publishTitle"
        :disabled="Boolean(publishBlockedReason(active))"
        @click="publish(active)"
      >
        {{ publishLabel(active) }}
      </button>
      <button
        type="button"
        class="image-dropzone create-tile"
        :title="ACTION_TITLES.clone"
        @click="startDraft('clone')"
      >
        Clone
      </button>
      <button
        type="button"
        class="image-dropzone create-tile"
        :aria-label="`Rename ${active.name}`"
        :title="active.locked ? 'Unlock this workflow to rename it' : 'Rename this workflow'"
        :disabled="active.locked"
        @click="startRename(active)"
      >
        Rename
      </button>
      <button
        type="button"
        class="image-dropzone create-tile"
        :aria-label="`History of ${active.name}`"
        :aria-expanded="historyWorkflowId === active.id && Boolean(active.storeEntryId)"
        :title="historyTitle(active)"
        :disabled="!active.storeEntryId"
        @click="toggleHistory(active)"
      >
        History
      </button>
    </div>
    <WorkflowStoreSection :project-path="projectPath" />
    <SwimlaneStoreSection :project-path="projectPath" />
    <RepublishChoiceDialog
      v-if="republishingWorkflow"
      :workflow-name="republishingWorkflow.name"
      @choose="chooseRepublish"
      @cancel="republishingWorkflow = null"
    />
  </section>
</template>
