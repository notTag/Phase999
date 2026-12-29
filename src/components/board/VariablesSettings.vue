<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { cleanVariable, sameVariableKey, variableProblem, type BoardVariable, type VariableProblem } from '@/shared/projectTypes'
import { useBoardContext } from './boardContext'

interface VariableRow extends BoardVariable {
  id: number
  saved?: BoardVariable
  stored?: BoardVariable
  problem?: VariableProblem
}

const SAVE_FAILED: VariableProblem = { message: 'Not saved: the board could not be updated. Press Enter to try again.' }

const { projectPath, store } = useBoardContext()
const editedBoardPath = projectPath.value

const sectionId = useId()
const section = ref<HTMLElement>()
let nextRowId = 0

const storedVariables = computed(() => store.board(editedBoardPath).variables ?? [])
const rowFor = (variable: BoardVariable): VariableRow => ({ id: nextRowId++, ...variable, saved: variable, stored: variable })
const rows = ref(storedVariables.value.map(rowFor))

const isNew = (row: VariableRow) => !row.saved
const isBlank = (row: VariableRow) => !row.key.trim() && !row.value.trim()
const isUnchanged = (row: VariableRow) => row.key === row.saved?.key && row.value === row.saved?.value
const hasNewRow = computed(() => rows.value.some(isNew))

const savedVariables = () => rows.value.flatMap(({ saved }) => (saved ? [{ key: saved.key, value: saved.value }] : []))
const isShowingStored = () => JSON.stringify(storedVariables.value) === JSON.stringify(savedVariables())

const refreshedRow = (stored: BoardVariable): VariableRow => {
  const shownRow = rows.value.find((row) => row.saved && sameVariableKey(row.saved.key, stored.key))
  if (!shownRow) return rowFor(stored)
  return isUnchanged(shownRow) ? { ...shownRow, ...stored, saved: stored, stored } : { ...shownRow, saved: stored, stored }
}

const showStoredVariables = () => {
  if (isShowingStored()) return
  const newRows = rows.value.filter(isNew)
  rows.value = [...storedVariables.value.map(refreshedRow), ...newRows]
}

const isStored = ({ saved }: VariableRow) =>
  storedVariables.value.some((stored) => stored.key === saved?.key && stored.value === saved.value)

const settleRow = (row: VariableRow) => {
  if (isStored(row)) {
    row.stored = row.saved
  } else if (row.saved !== row.stored) {
    row.saved = row.stored
    row.problem = SAVE_FAILED
  }
}

const settleSaves = () => {
  rows.value.forEach(settleRow)
  showStoredVariables()
}

let pendingSaves = 0
watch(storedVariables, () => {
  if (pendingSaves === 0) showStoredVariables()
})

const save = async () => {
  pendingSaves += 1
  await store.setVariables(editedBoardPath, savedVariables())
  pendingSaves -= 1
  if (pendingSaves === 0) settleSaves()
}

const problemOf = (row: VariableRow) => {
  const otherVariables = rows.value.flatMap((other) => (other.saved && other.id !== row.id ? [other.saved] : []))
  return variableProblem(row, otherVariables)
}

const acceptEdit = (row: VariableRow): boolean => {
  Object.assign(row, cleanVariable(row))
  row.problem = undefined
  if (isUnchanged(row)) return false
  row.saved = { key: row.key, value: row.value }
  return true
}

const removeRow = (row: VariableRow) => {
  rows.value = rows.value.filter((other) => other.id !== row.id)
}

const commitRow = (row: VariableRow) => {
  if (isNew(row) && isBlank(row)) return removeRow(row)
  row.problem = problemOf(row)
  if (!row.problem && acceptEdit(row)) void save()
}

const commitOnLeave = (row: VariableRow, event: FocusEvent) => {
  const rowElement = event.currentTarget as HTMLElement
  const staysInRow = rowElement.contains(event.relatedTarget as Node | null)
  const onlyLeftTheWindow = rowElement.contains(document.activeElement)
  if (staysInRow || (onlyLeftTheWindow && problemOf(row))) return
  commitRow(row)
}

const focusAddButton = async () => {
  await nextTick()
  const addButton = section.value?.querySelector<HTMLElement>('.graph-rule-add')
  const newKeyBox = section.value?.querySelector<HTMLElement>('.next-lane-rule:last-of-type .variable-key')
  const focusTarget = addButton ?? newKeyBox
  focusTarget?.focus()
}

const commitOnEnter = (row: VariableRow, event: KeyboardEvent) => {
  if (event.isComposing) return
  event.preventDefault()
  commitRow(row)
  if (!rows.value.some((other) => other.id === row.id)) void focusAddButton()
}

const addRow = async () => {
  rows.value.push({ id: nextRowId++, key: '', value: '' })
  await nextTick()
  const keyBoxes = section.value?.querySelectorAll<HTMLElement>('.variable-key') ?? []
  Array.from(keyBoxes).at(-1)?.focus()
}

const deleteRow = (row: VariableRow) => {
  removeRow(row)
  if (row.saved) void save()
  void focusAddButton()
}

const problemId = (row: VariableRow) => `${sectionId}-problem-${row.id}`
const boxProblem = (row: VariableRow, field: keyof BoardVariable) => {
  const isAtFault = row.problem?.field === field
  return { 'aria-invalid': isAtFault, 'aria-describedby': isAtFault ? problemId(row) : undefined }
}

onBeforeUnmount(() => {
  const acceptedEdits = rows.value.filter((row) => !problemOf(row) && acceptEdit(row))
  if (acceptedEdits.length > 0) void save()
})
</script>

<template>
  <div ref="section" class="variables">
    <p class="eyebrow">Variables</p>
    <p class="field-hint">
      Text you reuse on this board. Write <code v-pre>{{key}}</code> in a ticket description, prompt, rule or standing answer, and
      agents get the value in its place. Ticket titles stay as typed.
    </p>
    <p class="field-hint">
      <strong>Not for passwords or API keys.</strong> Values are stored as plain text and sent to agents.
    </p>
    <p v-if="rows.length === 0">
      No variables yet. For example, with the key <code>A</code> and the value <code>Apple</code>, <code v-pre>{{A}}</code> in a
      prompt or ticket reaches the agent as <code>Apple</code>.
    </p>
    <div class="next-lane-rules">
      <div v-if="rows.length > 0" class="next-lane-rules-header" aria-hidden="true">
        <span class="variable-key-header">Key</span>
        <span class="variable-value-header">Value</span>
      </div>
      <template v-for="(row, index) in rows" :key="row.id">
        <div class="graph-rule next-lane-rule" @focusout="commitOnLeave(row, $event)">
          <textarea
            v-model="row.key"
            class="variable-key"
            rows="1"
            spellcheck="false"
            :aria-label="`Key ${index + 1}`"
            v-bind="boxProblem(row, 'key')"
            :placeholder="isNew(row) ? 'e.g. staging_url' : undefined"
            @keydown.enter="commitOnEnter(row, $event)"
          />
          <textarea
            v-model="row.value"
            class="variable-value"
            rows="1"
            spellcheck="false"
            :aria-label="`Value ${index + 1}`"
            v-bind="boxProblem(row, 'value')"
            :placeholder="isNew(row) ? 'e.g. https://staging.example.com' : undefined"
            @keydown.enter="commitOnEnter(row, $event)"
          />
          <button
            type="button"
            class="secondary graph-rule-delete"
            :aria-label="`Delete variable ${row.key || index + 1}`"
            title="Delete variable"
            @click="deleteRow(row)"
          >×</button>
        </div>
        <span v-if="row.problem" :id="problemId(row)" class="field-hint field-error" role="alert">{{ row.problem.message }}</span>
      </template>
      <button v-if="!hasNewRow" type="button" class="secondary graph-rule-add" @click="addRow">+ Add variable</button>
    </div>
    <p class="field-hint">
      Changes reach agents started from now on. Agents already running keep the values they started with.
    </p>
  </div>
</template>

<style scoped>
.variables {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.variables p {
  margin: 0;
}

.variables .field-hint {
  max-width: 65ch;
}

.variables .variable-key,
.variables .variable-key-header {
  flex: 2;
}

.variables .variable-key {
  font: 0.875rem/1.45rem ui-monospace, SFMono-Regular, monospace;
}

.variables .variable-value,
.variables .variable-value-header {
  flex: 3;
}

.variables .next-lane-rule textarea {
  resize: none;
}

.variables textarea[aria-invalid='true'] {
  border-color: var(--color-destructive);
}
</style>
