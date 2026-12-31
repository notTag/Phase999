<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useId } from 'vue'
import { ignoreHeldKey } from '@/components/ignoreHeldKey'
import { phase999Api } from '@/services/phase999Api'
import { ipcErrorMessage } from '@/shared/ipcError'
import { plural, type TrashedTicket } from '@/shared/projectTypes'
import { useBoardContext } from './boardContext'
import { formatDateTime } from './boardFormat'
import ConfirmDeleteModal from './ConfirmDeleteModal.vue'
import { ALL_GONE_TEXT, deletedForeverText, deleteForeverQuestion, emptyTrashQuestion, goneFromTrashText, restoredText } from './trashText'

const emit = defineEmits<{ close: [] }>()

const { store, projectPath } = useBoardContext()
const trashPath = projectPath.value

type RowAction = 'restoring' | 'deleting'
type PendingDeletion = { kind: 'one'; ticket: TrashedTicket } | { kind: 'all'; tickets: TrashedTicket[] }

const titleId = useId()
const modalRoot = ref<HTMLElement | null>(null)
const closeButton = ref<HTMLButtonElement | null>(null)
const tickets = ref<TrashedTicket[]>()
const loadError = ref<string>()
const rowActions = reactive(new Map<string, RowAction>())
const isEmptying = ref(false)
const result = ref<string>()
const failure = ref<string>()
const pendingDeletion = ref<PendingDeletion>()
let confirmOpener: HTMLElement | undefined
let isClosed = false
const removedIds: string[] = []

const restoreLabel = (id: string) => (rowActions.get(id) === 'restoring' ? 'Restoring…' : 'Restore')
const deleteLabel = (id: string) => (rowActions.get(id) === 'deleting' ? 'Deleting…' : 'Delete forever')
const isRowBusy = (id: string) => isEmptying.value || rowActions.has(id)
const isEmptyBlocked = computed(() => isEmptying.value || rowActions.size > 0)

const announceResult = (text: string) => {
  if (isClosed) store.notice = text
  else result.value = text
}

const announceFailure = (text: string) => {
  if (isClosed) store.error = text
  else failure.value = text
}

const clearOutcome = () => {
  result.value = undefined
  failure.value = undefined
}

const loadTrash = async (): Promise<boolean> => {
  const removedCountBefore = removedIds.length
  try {
    const listed = await phase999Api.listTrash(trashPath)
    const removedWhileLoading = removedIds.slice(removedCountBefore)
    tickets.value = listed.filter(({ id }) => !removedWhileLoading.includes(id))
    loadError.value = undefined
    return true
  } catch (error) {
    loadError.value = `Couldn't load the trash: ${ipcErrorMessage(error)}`
    return false
  }
}

const retryLoad = async () => {
  loadError.value = undefined
  tickets.value = undefined
  closeButton.value?.focus()
  await loadTrash()
}

const rowOf = (id: string) => modalRoot.value?.querySelector<HTMLElement>(`[data-trashed-id="${id}"]`)

const isListed = (id: string) => (tickets.value ?? []).some((ticket) => ticket.id === id)

const removeFromList = (ids: string[]) => {
  removedIds.push(...ids)
  tickets.value = (tickets.value ?? []).filter(({ id }) => !ids.includes(id))
}

const isFocusLost = () => document.activeElement === null || document.activeElement === document.body

const changeListKeepingFocus = async <Result>(leavingId: string, changeList: () => Result | Promise<Result>): Promise<Result> => {
  const idsBefore = (tickets.value ?? []).map(({ id }) => id)
  const position = idsBefore.indexOf(leavingId)
  const wasFocused = rowOf(leavingId)?.contains(document.activeElement) ?? false
  const changed = await changeList()
  await nextTick()
  if (isClosed || rowOf(leavingId) || !(wasFocused || isFocusLost())) return changed
  const nearestIds = [...idsBefore.slice(position + 1), ...idsBefore.slice(0, position).reverse()]
  const nearestRow = nearestIds.map(rowOf).find(Boolean)
  const focusTarget = nearestRow ?? closeButton.value
  focusTarget?.focus()
  return changed
}

const leaveList = (id: string) => changeListKeepingFocus(id, () => removeFromList([id]))

const reloadAfter = (ticket: TrashedTicket) => changeListKeepingFocus(ticket.id, loadTrash)

const reportGone = async (ticket: TrashedTicket) => {
  const isReloaded = await reloadAfter(ticket)
  announceResult(goneFromTrashText(ticket, isReloaded))
}

const runOnRow = async (ticket: TrashedTicket, action: RowAction, verb: string, work: () => Promise<void>) => {
  clearOutcome()
  rowActions.set(ticket.id, action)
  try {
    await work()
  } catch (error) {
    const isReloaded = await reloadAfter(ticket)
    if (isReloaded && !isListed(ticket.id)) announceResult(goneFromTrashText(ticket, isReloaded))
    else announceFailure(`Couldn't ${verb} #${ticket.number}: ${ipcErrorMessage(error)}`)
  } finally {
    rowActions.delete(ticket.id)
  }
}

const restore = async (ticket: TrashedTicket) => {
  if (isRowBusy(ticket.id)) return
  await runOnRow(ticket, 'restoring', 'restore', async () => {
    const restored = await store.restoreTrashedTicket(trashPath, ticket.id)
    if (!restored) return reportGone(ticket)
    await leaveList(ticket.id)
    announceResult(restoredText(restored, store.board(trashPath)))
  })
}

const deleteForever = (ticket: TrashedTicket) =>
  runOnRow(ticket, 'deleting', 'delete', async () => {
    const deletedIds = await phase999Api.deleteTrashedTickets([ticket.id])
    if (deletedIds.length === 0) return reportGone(ticket)
    await leaveList(ticket.id)
    announceResult(`Deleted #${ticket.number} forever.`)
  })

const emptyTrash = async (listedTickets: TrashedTicket[]) => {
  const listedIds = listedTickets.map(({ id }) => id)
  clearOutcome()
  isEmptying.value = true
  try {
    const deletedIds = await phase999Api.deleteTrashedTickets(listedIds)
    removeFromList(listedIds)
    await loadTrash()
    announceResult(deletedIds.length > 0 ? deletedForeverText(deletedIds.length) : ALL_GONE_TEXT)
  } catch (error) {
    await loadTrash()
    const remainingCount = (tickets.value ?? []).filter(({ id }) => listedIds.includes(id)).length
    if (remainingCount === 0) announceResult(deletedForeverText(listedIds.length))
    else announceFailure(`Couldn't delete ${plural(remainingCount, 'ticket')}: ${ipcErrorMessage(error)}`)
  } finally {
    isEmptying.value = false
  }
  await nextTick()
  if (!isClosed && isFocusLost()) closeButton.value?.focus()
}

const confirmText = computed(() => {
  const pending = pendingDeletion.value
  if (!pending) return undefined
  return pending.kind === 'one' ? deleteForeverQuestion(pending.ticket) : emptyTrashQuestion(pending.tickets.length)
})

const askToDelete = (pending: PendingDeletion, event: MouseEvent) => {
  confirmOpener = event.currentTarget as HTMLElement
  pendingDeletion.value = pending
}

const askToDeleteOne = (ticket: TrashedTicket, event: MouseEvent) => {
  if (!isRowBusy(ticket.id)) askToDelete({ kind: 'one', ticket }, event)
}

const askToEmpty = (event: MouseEvent) => {
  if (!isEmptyBlocked.value && tickets.value) askToDelete({ kind: 'all', tickets: tickets.value }, event)
}

const closeConfirm = () => {
  const pending = pendingDeletion.value
  pendingDeletion.value = undefined
  if (pending) confirmOpener?.focus()
  return pending
}

const confirmDeletion = () => {
  const pending = closeConfirm()
  if (pending?.kind === 'one') void deleteForever(pending.ticket)
  else if (pending) void emptyTrash(pending.tickets)
}

defineExpose({ closeConfirmOnEscape: () => closeConfirm() !== undefined })

onMounted(() => {
  closeButton.value?.focus()
  void loadTrash()
})
onBeforeUnmount(() => (isClosed = true))
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <section ref="modalRoot" class="modal open-tab-modal trash-modal" role="dialog" aria-modal="true" :aria-labelledby="titleId">
      <header class="open-tab-header">
        <h2 :id="titleId">Trash</h2>
        <button ref="closeButton" type="button" class="secondary icon-button" title="Close (Esc)" aria-label="Close" @click="emit('close')">
          ×
        </button>
      </header>
      <div role="status">
        <p v-if="result" class="trash-result">{{ result }}</p>
      </div>
      <p v-if="failure" class="trash-result field-error" role="alert">{{ failure }}</p>
      <div class="open-tab-lists">
        <div v-if="loadError" class="trash-message">
          <p class="field-error" role="alert">{{ loadError }}</p>
          <button type="button" class="secondary trash-button" @click="retryLoad">Try again</button>
        </div>
        <div v-else-if="!tickets" class="trash-message" role="status"><p>Loading…</p></div>
        <div v-else-if="tickets.length === 0" class="trash-message">
          <p>The trash is empty.</p>
          <p>Deleted tickets go here, and you can restore them.</p>
        </div>
        <ul v-else class="trash-list">
          <li
            v-for="ticket in tickets"
            :key="ticket.id"
            class="trash-row"
            tabindex="-1"
            :data-trashed-id="ticket.id"
            :aria-busy="rowActions.has(ticket.id) || undefined"
          >
            <span class="trash-row-text">
              <span class="trash-row-title" :title="ticket.title"><span class="trash-row-number">#{{ ticket.number }}</span> {{ ticket.title }}</span>
              <span class="trash-row-meta">
                <span>{{ ticket.laneName }}</span>
                <span class="trash-row-time">Deleted {{ formatDateTime(ticket.deletedAt) }}</span>
              </span>
            </span>
            <button
              type="button"
              class="secondary trash-button trash-restore"
              :aria-label="`${restoreLabel(ticket.id)} #${ticket.number}`"
              :aria-disabled="isRowBusy(ticket.id) || undefined"
              @keydown="ignoreHeldKey"
              @click="restore(ticket)"
            >
              {{ restoreLabel(ticket.id) }}
            </button>
            <button
              type="button"
              class="secondary trash-button danger"
              :aria-label="`${deleteLabel(ticket.id)} #${ticket.number}`"
              :aria-disabled="isRowBusy(ticket.id) || undefined"
              @click="askToDeleteOne(ticket, $event)"
            >
              {{ deleteLabel(ticket.id) }}
            </button>
          </li>
        </ul>
      </div>
      <footer v-if="tickets?.length && !loadError" class="trash-footer">
        <span>{{ plural(tickets.length, 'ticket') }}</span>
        <button type="button" class="secondary trash-button danger" :aria-disabled="isEmptyBlocked || undefined" @click="askToEmpty">
          {{ isEmptying ? 'Deleting…' : 'Empty trash' }}
        </button>
      </footer>
    </section>
  </div>
  <ConfirmDeleteModal
    v-if="confirmText"
    :eyebrow="confirmText.action"
    question-id="delete-forever-question"
    :confirm-label="confirmText.action"
    @cancel="closeConfirm"
    @confirm="confirmDeletion"
  >
    <p id="delete-forever-question">{{ confirmText.question }}</p>
    <p v-for="detail in confirmText.details" :key="detail" class="confirm-detail">{{ detail }}</p>
  </ConfirmDeleteModal>
</template>
