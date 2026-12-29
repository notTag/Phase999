import { nextTick, onBeforeUnmount, reactive } from 'vue'
import { closeButtonLabel } from '@/components/openTabCloseText'
import type { RowErrors } from '@/components/openTabFocus'
import type { OpenSession } from '@/shared/openSessions'
import { canResumeOnceClosed, closeRefusal, closeSession, runningTicketOf } from '@/stores/closeSession'
import type { ProjectsStore } from '@/stores/projects'

interface PendingClose {
  session: OpenSession
  isRunOver: boolean
  isResumable: boolean
  closeButton: HTMLElement
}

export interface OpenTabClose {
  pending: PendingClose | null
  isClosing: (session: OpenSession) => boolean
  labelOf: (session: OpenSession) => string
  request: (session: OpenSession, event: MouseEvent) => void
  confirm: () => void
  cancel: () => boolean
}

const focusAfterRemoval = (closeButton: HTMLElement): (() => void) => {
  const row = closeButton.closest('li')
  if (!row?.contains(document.activeElement)) return () => undefined
  const section = row.closest('.open-tab-list')
  const dialog = row.closest('.open-tab-modal')
  const neighbour = row.nextElementSibling ?? row.previousElementSibling
  return () => {
    const focusChoices = [
      closeButton,
      neighbour?.querySelector<HTMLElement>('.open-tab-close'),
      section?.querySelector<HTMLElement>('button:not(:disabled)'),
      dialog?.querySelector<HTMLElement>('.open-tab-header button')
    ]
    focusChoices.find((button) => button?.isConnected)?.focus()
  }
}

export const useOpenTabClose = (
  store: ProjectsStore,
  rowErrors: RowErrors,
  onClosed: (session: OpenSession, leadStillRunning: OpenSession | undefined) => void
): OpenTabClose => {
  const closingKeys = reactive(new Set<string>())
  const endedTabReferences = reactive(new Map<string, string>())
  let isUnmounted = false
  onBeforeUnmount(() => (isUnmounted = true))

  const close = async (session: OpenSession, closeButton: HTMLElement) => {
    const { key } = session
    closingKeys.add(key)
    rowErrors.delete(key)
    const result = await closeSession(store, session, endedTabReferences.get(key))
    if (isUnmounted) {
      if (!result.closed) store.error = `${closeButtonLabel(session, false, false)}: ${result.message}`
      return
    }
    if (!result.closed) {
      if (result.endedTabReference) endedTabReferences.set(key, result.endedTabReference)
      rowErrors.set(key, result.message)
      closingKeys.delete(key)
      return
    }
    const moveFocus = focusAfterRemoval(closeButton)
    onClosed(session, result.leadStillRunning)
    closingKeys.delete(key)
    endedTabReferences.delete(key)
    await nextTick()
    moveFocus()
  }

  const takePending = (): PendingClose | null => {
    const pending = tabClose.pending
    tabClose.pending = null
    pending?.closeButton.focus()
    return pending
  }

  const tabClose: OpenTabClose = reactive({
    pending: null,
    isClosing: ({ key }: OpenSession) => closingKeys.has(key),
    labelOf: (session: OpenSession) =>
      closeButtonLabel(session, closingKeys.has(session.key), endedTabReferences.has(session.key)),
    request: (session: OpenSession, event: MouseEvent) => {
      if (closingKeys.has(session.key)) return
      const closeButton = event.currentTarget as HTMLElement
      const needsNoQuestion = endedTabReferences.has(session.key) || closeRefusal(store, session) !== undefined
      if (needsNoQuestion) return void close(session, closeButton)
      const isRunOver = session.owner.kind === 'ticket' && !runningTicketOf(store, session)
      tabClose.pending = { session, isRunOver, isResumable: canResumeOnceClosed(store, session), closeButton }
    },
    confirm: () => {
      const pending = takePending()
      if (pending) void close(pending.session, pending.closeButton)
    },
    cancel: () => takePending() !== null
  })
  return tabClose
}
