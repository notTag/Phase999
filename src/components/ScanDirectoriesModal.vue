<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'

import { focusIsUnclaimed } from '@/arrowNavigation'
import ConfirmDeleteModal from '@/components/board/ConfirmDeleteModal.vue'
import { ignoreHeldKey } from '@/components/ignoreHeldKey'
import OpenTabDialog from '@/components/OpenTabDialog.vue'
import ScanProgress from '@/components/ScanProgress.vue'
import { useProjectsStore } from '@/stores/projects'

const emit = defineEmits<{ close: []; addDirectory: [directory: string] }>()

const store = useProjectsStore()
const dialog = ref<InstanceType<typeof OpenTabDialog> | null>(null)
let isClosed = false
onBeforeUnmount(() => (isClosed = true))

const elementsMatching = (selector: string): HTMLElement[] => [...(dialog.value?.$el.querySelectorAll(selector) ?? [])]
const removeButtons = () => elementsMatching('.path-remove')
const archivedRows = () => elementsMatching('.archived-row')
const nearestTo = (elements: HTMLElement[], index: number) => elements[Math.min(index, elements.length - 1)]

const pendingRemoval = ref<string | null>(null)

const closeConfirm = () => {
  const directory = pendingRemoval.value
  if (directory === null) return false
  pendingRemoval.value = null
  const directoryIndex = store.state.scanDirectories.indexOf(directory)
  removeButtons()[directoryIndex]?.focus()
  return true
}
defineExpose({ closeConfirmOnEscape: closeConfirm })

const removePendingDirectory = async () => {
  const directory = pendingRemoval.value
  if (directory === null) return
  const directoryIndex = store.state.scanDirectories.indexOf(directory)
  closeConfirm()
  await store.removeScanDirectory(directory)
  await nextTick()
  if (isClosed || !focusIsUnclaimed()) return
  const nearestRemoveButton = nearestTo(removeButtons(), directoryIndex)
  if (nearestRemoveButton) nearestRemoveButton.focus()
  else dialog.value?.focusClose()
}

const ticketCountLabel = (projectPath: string) => {
  const ticketCount = store.state.boards?.[projectPath]?.tickets.length ?? 0
  return `${ticketCount} ${ticketCount === 1 ? 'ticket' : 'tickets'}`
}

const restoringPath = ref<string | null>(null)

const focusAfterRestore = (rowIndex: number, wasRestored: boolean) => {
  if (isClosed || !focusIsUnclaimed()) return
  const nearestRow = nearestTo(archivedRows(), rowIndex)
  if (!nearestRow) return dialog.value?.focusClose()
  const focusTarget = wasRestored ? nearestRow : nearestRow.querySelector('button')
  focusTarget?.focus()
}

const restoreArchivedProject = async (projectPath: string, rowIndex: number) => {
  restoringPath.value = projectPath
  const wasRestored = await store.restoreProject(projectPath)
  restoringPath.value = null
  await nextTick()
  focusAfterRestore(rowIndex, wasRestored)
}

const isWebBuild = import.meta.env.MODE === 'web'
const typedDirectory = ref('')
const typedDirectoryIsAbsolute = computed(() => typedDirectory.value.trim().startsWith('/'))

const addTypedDirectory = () => {
  if (!typedDirectoryIsAbsolute.value) return
  const directory = typedDirectory.value.trim()
  typedDirectory.value = ''
  emit('addDirectory', directory)
}
</script>

<template>
  <OpenTabDialog ref="dialog" title="Scan directories" class="scan-directories-modal" @close="emit('close')">
    <template #notice>
      <div v-if="store.scanning" class="scan-directories-progress">
        <ScanProgress />
        <button type="button" class="secondary" @click="store.cancelScan()">Cancel</button>
      </div>
    </template>
    <div v-if="store.state.scanDirectories.length" class="path-list">
      <span v-for="directory in store.state.scanDirectories" :key="directory" class="path-row">
        <button
          type="button"
          class="path-remove"
          :title="`Remove ${directory}`"
          :aria-label="`Remove ${directory}`"
          @keydown="ignoreHeldKey"
          @click="pendingRemoval = directory"
        >
          ×
        </button>
        <code>{{ directory }}</code>
      </span>
    </div>
    <p v-else>No scan directories selected.</p>
    <form v-if="isWebBuild" class="path-add" @submit.prevent="addTypedDirectory">
      <input v-model="typedDirectory" placeholder="/Users/you/Code" aria-label="Absolute folder path" />
      <button type="submit" class="secondary" :disabled="store.scanning || !typedDirectoryIsAbsolute">Add path</button>
    </form>
    <section v-if="store.archivedProjects.length" class="archived-projects" aria-labelledby="archived-projects-heading">
      <h3 id="archived-projects-heading">Archived projects</h3>
      <p>From scan directories you deleted. Their tickets and notes are kept.</p>
      <ul class="archived-list">
        <li
          v-for="(project, rowIndex) in store.archivedProjects"
          :key="project.path"
          class="archived-row"
          tabindex="-1"
        >
          <button
            type="button"
            class="secondary"
            :disabled="store.scanning"
            :title="store.scanning ? 'Scanning…' : undefined"
            :aria-label="`Restore ${project.name}`"
            @keydown="ignoreHeldKey"
            @click="restoreArchivedProject(project.path, rowIndex)"
          >
            {{ restoringPath === project.path ? 'Restoring…' : 'Restore' }}
          </button>
          <span class="archived-row-text">
            <span class="archived-row-name">{{ project.name }}</span> <span class="archived-row-count">{{ ticketCountLabel(project.path) }}</span>
            <code>{{ project.path }}</code>
          </span>
        </li>
      </ul>
    </section>
  </OpenTabDialog>
  <ConfirmDeleteModal
    v-if="pendingRemoval"
    eyebrow="Remove scan directory"
    question-id="remove-directory-question"
    @cancel="closeConfirm"
    @confirm="removePendingDirectory"
  >
    <h2 id="remove-directory-question">Would you like to delete this item?</h2>
    <code>{{ pendingRemoval }}</code>
  </ConfirmDeleteModal>
</template>
