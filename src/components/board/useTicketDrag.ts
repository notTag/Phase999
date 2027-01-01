import { computed, nextTick, ref, type Ref } from 'vue'
import { carriedTicketIds, type LaneDropAnchor, type Ticket } from '@/shared/projectTypes'

type TicketDragSources = {
  boardElement: Ref<HTMLElement | null>
  selectedTicketIds: () => Set<string>
  visibleTickets: () => Ticket[]
  ticketsInLane: (laneId: string) => Ticket[]
  dropTickets: (ticketIds: string[], laneId: string, anchor: LaneDropAnchor) => Promise<unknown>
  finishMotion: () => void
  releaseCards: (ticketIds: string[], place: DOMRect) => () => void
}

type VerticalSpan = { top: number; bottom: number }

const MAX_STACK_LAYERS = 3
const STACK_GHOST_PADDING = 8
const HALF_CARD_GAP_PX = 4
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

export const useTicketDrag = ({
  boardElement,
  selectedTicketIds,
  visibleTickets,
  ticketsInLane,
  dropTickets,
  finishMotion,
  releaseCards
}: TicketDragSources) => {
  const draggedTicketId = ref<string | null>(null)
  let grab: { offsetX: number; offsetY: number; width: number; height: number } | null = null

  const carriedIds = computed(() => {
    const ticketId = draggedTicketId.value
    if (!ticketId) return new Set<string>()
    return new Set(carriedTicketIds(ticketId, selectedTicketIds(), visibleTickets()))
  })

  const isCarriedBehind = (ticketId: string) => carriedIds.value.has(ticketId) && ticketId !== draggedTicketId.value

  const buildStackGhost = (card: HTMLElement, carriedCount: number): HTMLElement => {
    const ghost = document.createElement('div')
    ghost.className = 'ticket-drag-stack'
    ghost.style.width = `${card.offsetWidth}px`
    const layersBehind = Math.min(carriedCount, MAX_STACK_LAYERS) - 1
    for (let depth = layersBehind; depth >= 1; depth--) {
      const layer = document.createElement('div')
      layer.className = 'ticket-drag-layer'
      layer.style.setProperty('--stack-depth', String(depth))
      ghost.append(layer)
    }
    const frontCard = card.cloneNode(true) as HTMLElement
    frontCard.classList.add('ticket-drag-front')
    const countBadge = document.createElement('span')
    countBadge.className = 'ticket-drag-count'
    countBadge.textContent = String(carriedCount)
    ghost.append(frontCard, countBadge)
    return ghost
  }

  const showAtRestingSizeForDragImage = (card: HTMLElement) => {
    card.classList.add('ticket-at-rest')
    setTimeout(() => card.classList.remove('ticket-at-rest'))
  }

  const startTicketDrag = (event: DragEvent, ticketId: string) => {
    finishMotion()
    draggedTicketId.value = ticketId
    const carriedCount = carriedIds.value.size
    const card = event.currentTarget as HTMLElement
    const cardBounds = card.getBoundingClientRect()
    const offsetX = event.clientX - cardBounds.left
    const offsetY = event.clientY - cardBounds.top
    grab = { offsetX, offsetY, width: cardBounds.width, height: cardBounds.height }
    showAtRestingSizeForDragImage(card)
    if (carriedCount < 2 || !event.dataTransfer) return
    const ghost = buildStackGhost(card, carriedCount)
    document.body.append(ghost)
    const pointerX = offsetX + STACK_GHOST_PADDING
    const pointerY = offsetY + STACK_GHOST_PADDING
    event.dataTransfer.setDragImage(ghost, pointerX, pointerY)
    requestAnimationFrame(() => ghost.remove())
  }

  const ticketDrop = ref<{ laneId: string; anchor: LaneDropAnchor; indicatorTop: number } | null>(null)

  const endTicketDrag = () => {
    draggedTicketId.value = null
    ticketDrop.value = null
    grab = null
  }

  const releasePlaceAt = (event: DragEvent) => {
    if (!grab) return null
    return new DOMRect(event.clientX - grab.offsetX, event.clientY - grab.offsetY, grab.width, grab.height)
  }

  const isBelowPointer = (card: HTMLElement, pointerY: number) => {
    const rect = card.getBoundingClientRect()
    const cardMidpoint = rect.top + rect.height / 2
    return cardMidpoint > pointerY
  }

  const cardViewportOf = (laneBody: HTMLElement): VerticalSpan => {
    const { top, bottom } = laneBody.getBoundingClientRect()
    const glowReach = Number.parseFloat(getComputedStyle(laneBody).scrollPaddingTop) || 0
    return { top: top + glowReach, bottom: bottom - glowReach }
  }

  const isInsideViewport = (card: HTMLElement, viewport: VerticalSpan) => {
    const rect = card.getBoundingClientRect()
    return rect.bottom > viewport.top && rect.top < viewport.bottom
  }

  const indicatorViewportY = (viewport: VerticalSpan, beforeCard?: HTMLElement, lastCard?: HTMLElement) => {
    if (beforeCard) return beforeCard.getBoundingClientRect().top - HALF_CARD_GAP_PX
    if (lastCard) return lastCard.getBoundingClientRect().bottom + HALF_CARD_GAP_PX
    return viewport.top
  }

  const ticketAnchorAt = (laneElement: HTMLElement, pointerY: number) => {
    const laneBody = laneElement.querySelector<HTMLElement>('.lane-body') ?? laneElement
    const viewport = cardViewportOf(laneBody)
    const cards = Array.from(laneBody.querySelectorAll<HTMLElement>('.ticket[data-ticket-id]'))
    const neighbours = cards.filter(
      (card) => !carriedIds.value.has(card.dataset.ticketId ?? '') && isInsideViewport(card, viewport)
    )
    const pointerInViewport = clamp(pointerY, viewport.top, viewport.bottom)
    const beforeCard = neighbours.find((card) => isBelowPointer(card, pointerInViewport))
    const lastCard = neighbours.at(-1)
    const afterCard = beforeCard ? undefined : lastCard
    const anchor: LaneDropAnchor = {
      beforeTicketId: beforeCard?.dataset.ticketId ?? null,
      afterTicketId: afterCard?.dataset.ticketId ?? null
    }
    const indicatorY = clamp(indicatorViewportY(viewport, beforeCard, lastCard), viewport.top, viewport.bottom)
    const indicatorTop = indicatorY - laneElement.getBoundingClientRect().top
    return { anchor, indicatorTop }
  }

  const isSameDrop = (
    current: typeof ticketDrop.value,
    next: { laneId: string; anchor: LaneDropAnchor; indicatorTop: number }
  ) =>
    current?.laneId === next.laneId &&
    current.indicatorTop === next.indicatorTop &&
    current.anchor.beforeTicketId === next.anchor.beforeTicketId &&
    current.anchor.afterTicketId === next.anchor.afterTicketId

  const trackTicketDrop = (laneId: string, event: DragEvent) => {
    if (!draggedTicketId.value) return
    const laneElement = event.currentTarget as HTMLElement
    const nextDrop = { laneId, ...ticketAnchorAt(laneElement, event.clientY) }
    if (!isSameDrop(ticketDrop.value, nextDrop)) ticketDrop.value = nextDrop
  }

  const leaveTicketDrop = (laneId: string, event: DragEvent) => {
    const laneElement = event.currentTarget as HTMLElement
    const stillInsideLane = laneElement.contains(event.relatedTarget as Node | null)
    if (!stillInsideLane && ticketDrop.value?.laneId === laneId) ticketDrop.value = null
  }

  const dropOnLane = async (laneId: string, event: DragEvent) => {
    const ticketId = draggedTicketId.value
    const ticketIds = [...carriedIds.value]
    const laneElement = event.currentTarget as HTMLElement
    const { anchor } = ticketAnchorAt(laneElement, event.clientY)
    const releasePlace = releasePlaceAt(event)
    endTicketDrag()
    if (!ticketId || !releasePlace) return
    const draggedOnTop = [...ticketIds.filter((carriedId) => carriedId !== ticketId), ticketId]
    const forgetRelease = releaseCards(draggedOnTop, releasePlace)
    try {
      await dropTickets(ticketIds, laneId, anchor)
    } finally {
      forgetRelease()
    }
  }

  const focusTicketCard = (ticketId: string) => {
    const cardSelector = `.ticket[data-ticket-id="${CSS.escape(ticketId)}"]`
    const card = boardElement.value?.querySelector<HTMLElement>(cardSelector)
    card?.focus()
  }

  let keyboardMoveSaving: Promise<unknown> | null = null

  const moveTicketByKeyboard = async (ticket: Ticket, direction: 'up' | 'down') => {
    if (keyboardMoveSaving) return
    const laneTickets = ticketsInLane(ticket.laneId)
    const position = laneTickets.findIndex((entry) => entry.id === ticket.id)
    const neighbour = laneTickets[direction === 'up' ? position - 1 : position + 1]
    if (position < 0 || !neighbour) return
    const anchor: LaneDropAnchor =
      direction === 'up'
        ? { beforeTicketId: neighbour.id, afterTicketId: null }
        : { beforeTicketId: null, afterTicketId: neighbour.id }
    keyboardMoveSaving = dropTickets([ticket.id], ticket.laneId, anchor)
    try {
      await nextTick()
      focusTicketCard(ticket.id)
      await keyboardMoveSaving
    } finally {
      keyboardMoveSaving = null
    }
  }

  return {
    draggedTicketId,
    isCarriedBehind,
    startTicketDrag,
    ticketDrop,
    endTicketDrag,
    trackTicketDrop,
    leaveTicketDrop,
    dropOnLane,
    moveTicketByKeyboard
  }
}
