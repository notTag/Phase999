<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ipcErrorMessage } from '@/shared/ipcError'
import { priorityOptions, statusOptions, type ProjectPriority, type ProjectStatus } from '@/shared/projectTypes'
import { useProjectsStore } from '@/stores/projects'

const emit = defineEmits<{ close: [] }>()

const store = useProjectsStore()

const visibleStatusOptions = statusOptions.filter((option) => option.value !== 'hidden')

const name = ref('')
const parentDirectory = ref(store.state.scanDirectories[0] ?? '')
const status = ref<ProjectStatus>('active')
const priority = ref<ProjectPriority>('none')
const creating = ref(false)
const error = ref<string | null>(null)
const nameInput = ref<HTMLInputElement | null>(null)

const trimmedName = computed(() => name.value.trim())
const trimmedParent = computed(() => parentDirectory.value.trim().replace(/\/+$/, ''))
const targetPreview = computed(() => `${trimmedParent.value}/${trimmedName.value}`)
const canCreate = computed(
  () => !creating.value && !store.scanning && Boolean(trimmedName.value) && trimmedParent.value.startsWith('/')
)

const close = () => {
  if (!creating.value) emit('close')
}

const browse = async () => {
  const picked = await store.pickDirectory()
  if (picked) parentDirectory.value = picked
}

const create = async () => {
  if (!canCreate.value) return
  creating.value = true
  error.value = null
  try {
    const request = { name: trimmedName.value, parentDirectory: trimmedParent.value }
    await store.createProject(request, { status: status.value, priority: priority.value })
    creating.value = false
    emit('close')
  } catch (createError) {
    error.value = ipcErrorMessage(createError)
    creating.value = false
  }
}

const closeOnEscape = (event: KeyboardEvent) => {
  if (event.key !== 'Escape') return
  event.preventDefault()
  close()
}

onMounted(() => {
  window.addEventListener('keydown', closeOnEscape)
  nameInput.value?.focus()
})
onBeforeUnmount(() => window.removeEventListener('keydown', closeOnEscape))
</script>

<template>
  <div class="modal-backdrop" @click.self="close">
    <form class="modal new-project-modal" @submit.prevent="create">
      <p class="eyebrow">New project</p>
      <label>
        Name
        <input v-model="name" class="ticket-title-input" ref="nameInput" placeholder="my-project" :disabled="creating" />
      </label>
      <label>
        Parent directory
        <span class="new-project-parent">
          <input v-model="parentDirectory" placeholder="/Users/you/Code" :disabled="creating" />
          <button type="button" class="secondary" :disabled="creating" @click="browse">Browse</button>
        </span>
      </label>
      <code class="new-project-preview">{{ targetPreview }}</code>
      <div class="field-row">
        <label>
          Status
          <select v-model="status" :disabled="creating">
            <option v-for="option in visibleStatusOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
        </label>
        <label>
          Priority
          <select v-model="priority" :disabled="creating">
            <option v-for="option in priorityOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
        </label>
      </div>
      <span v-if="error" class="field-hint field-error" role="alert">{{ error }}</span>
      <div class="modal-actions">
        <button type="button" class="secondary" :disabled="creating" @click="close">Cancel</button>
        <button type="submit" :disabled="!canCreate">{{ creating ? 'Creating…' : 'Create' }}</button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.new-project-modal {
  display: grid;
  gap: 12px;
  width: min(520px, 92vw);
}

.new-project-modal label {
  display: grid;
  gap: 4px;
}

.new-project-parent {
  display: flex;
  gap: 8px;
}

.new-project-parent input {
  flex: 1;
}

.new-project-preview {
  overflow-wrap: anywhere;
}

.new-project-modal .field-row > label {
  flex: 1 1 0;
  min-width: 140px;
}

.new-project-modal :is(input, select):disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
</style>
