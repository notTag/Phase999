import { nextTick, onBeforeUnmount, watch, type Ref } from 'vue'
import { focusIsUnclaimed } from '@/arrowNavigation'
import type { Ticket } from '@/shared/projectTypes'

type LaneChangeSlideSources = {
  boardElement: Ref<HTMLElement | null>
  boardKey: () => string
  tickets: () => Ticket[]
  isDragging: () => boolean
}

type Edge = 'top' | 'right' | 'bottom' | 'left'
type Cuts = Record<Edge, number>
type Place = Pick<DOMRect, 'left' | 'top' | 'width'>
type SlideStart = { place: Place; cuts: Cuts; liftOpacity: number }
type Slide = {
  card: HTMLElement
  copy: HTMLElement
  clock: Animation
  hiding: Animation
  contentSync: MutationObserver
  from: SlideStart
  cuts: Cuts
}

const SLIDE_MS = 300
const FADE_MS = 150
const SLIDE_EASING = 'ease-in-out'
const LONGEST_HIDE_MS = SLIDE_MS * 2
const SHADOW_ROOM_PX = 32
const SMALLEST_VISIBLE_PX = 0.5
const CARD_MOTION_ID = 'lane-change'
const EDGES: Edge[] = ['top', 'right', 'bottom', 'left']
const NO_CUTS: Cuts = { top: -SHADOW_ROOM_PX, right: -SHADOW_ROOM_PX, bottom: -SHADOW_ROOM_PX, left: -SHADOW_ROOM_PX }

const mix = (from: number, to: number, progress: number) => from + (to - from) * progress

const mixCuts = (from: Cuts, to: Cuts, progress: number): Cuts => ({
  top: mix(from.top, to.top, progress),
  right: mix(from.right, to.right, progress),
  bottom: mix(from.bottom, to.bottom, progress),
  left: mix(from.left, to.left, progress)
})

const motionIsAllowed = () => !document.hidden && !window.matchMedia('(prefers-reduced-motion: reduce)').matches

const cancelCardMotion = (card: HTMLElement) => {
  for (const animation of card.getAnimations()) {
    if (animation.id === CARD_MOTION_ID) animation.cancel()
  }
}

export const useLaneChangeSlide = ({ boardElement, boardKey, tickets, isDragging }: LaneChangeSlideSources) => {
  const slides = new Map<string, Slide>()
  const releasePlaces = new Map<string, Place>()
  let nextFrame = 0

  const cardOf = (ticketId: string) =>
    boardElement.value?.querySelector<HTMLElement>(`.ticket[data-ticket-id="${CSS.escape(ticketId)}"]`)

  const cardsInLane = (laneId: string) => [
    ...(boardElement.value?.querySelectorAll<HTMLElement>(`[data-lane-id="${CSS.escape(laneId)}"] .lane-body > .ticket`) ?? [])
  ]

  const boundsAround = (card: HTMLElement) => {
    const laneBody = card.closest('.lane-body')
    if (!laneBody || !boardElement.value) return null
    return {
      card: card.getBoundingClientRect(),
      lane: laneBody.getBoundingClientRect(),
      board: boardElement.value.getBoundingClientRect()
    }
  }

  const isOnScreen = (cardElement: HTMLElement) => {
    const bounds = boundsAround(cardElement)
    if (!bounds) return false
    const { card, lane, board } = bounds
    const centreX = card.left + card.width / 2
    const centreY = card.top + card.height / 2
    return centreY > lane.top && centreY < lane.bottom && centreX > board.left && centreX < board.right
  }

  const cutsOf = (cardElement: HTMLElement): Cuts => {
    const bounds = boundsAround(cardElement)
    if (!bounds) return NO_CUTS
    const { card, lane, board } = bounds
    const cutOrShadowRoom = (cut: number) => (cut > SMALLEST_VISIBLE_PX ? cut : -SHADOW_ROOM_PX)
    return {
      top: cutOrShadowRoom(lane.top - card.top),
      right: cutOrShadowRoom(card.right - board.right),
      bottom: cutOrShadowRoom(card.bottom - lane.bottom),
      left: cutOrShadowRoom(board.left - card.left)
    }
  }

  const endSlide = (ticketId: string) => {
    const slide = slides.get(ticketId)
    if (!slide) return
    slides.delete(ticketId)
    slide.copy.remove()
    slide.hiding.cancel()
    slide.contentSync.disconnect()
    delete slide.card.dataset.sliding
  }

  const drawSlide = (ticketId: string, slide: Slide) => {
    const isMoving = slide.clock.playState === 'running'
    if (!isMoving || !slide.card.isConnected || !isOnScreen(slide.card)) return endSlide(ticketId)
    const progress = slide.clock.effect?.getComputedTiming().progress ?? 0
    const { place, cuts } = slide.from
    const landing = slide.card.getBoundingClientRect()
    const left = mix(place.left, landing.left, progress)
    const top = mix(place.top, landing.top, progress)
    slide.cuts = mixCuts(cuts, cutsOf(slide.card), progress)
    const insets = EDGES.map((edge) => `${slide.cuts[edge]}px`)
    slide.copy.style.width = `${mix(place.width, landing.width, progress)}px`
    slide.copy.style.translate = `${left}px ${top}px`
    slide.copy.style.clipPath = `inset(${insets.join(' ')})`
  }

  const drawAllSlides = () => {
    for (const [ticketId, slide] of [...slides]) drawSlide(ticketId, slide)
    nextFrame = slides.size > 0 ? requestAnimationFrame(drawAllSlides) : 0
  }

  const copyOfCard = (card: HTMLElement) => {
    const copy = card.cloneNode(true) as HTMLElement
    delete copy.dataset.ticketId
    copy.inert = true
    copy.setAttribute('aria-hidden', 'true')
    copy.classList.add('ticket-slide')
    return copy
  }

  const keepContentInSync = (card: HTMLElement, copy: HTMLElement) => {
    const contentSync = new MutationObserver(() => copy.replaceChildren(...card.cloneNode(true).childNodes))
    contentSync.observe(card, { childList: true, characterData: true, subtree: true })
    return contentSync
  }

  const startSlide = (ticketId: string, card: HTMLElement, from: SlideStart) => {
    const copy = copyOfCard(card)
    boardElement.value?.append(copy)
    const timing = { duration: SLIDE_MS, easing: SLIDE_EASING, fill: 'both' } as const
    const clock = copy.animate([], timing)
    const lift = [{ opacity: from.liftOpacity }, { opacity: 1, offset: 0.3 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }]
    copy.animate(lift, { duration: SLIDE_MS, fill: 'both', pseudoElement: '::after' })
    const hiding = card.animate([{ opacity: 0 }, { opacity: 0 }], { duration: LONGEST_HIDE_MS })
    card.dataset.sliding = ''
    const contentSync = keepContentInSync(card, copy)
    const slide: Slide = { card, copy, clock, hiding, contentSync, from, cuts: from.cuts }
    slides.set(ticketId, slide)
    drawSlide(ticketId, slide)
    if (!nextFrame) nextFrame = requestAnimationFrame(drawAllSlides)
  }

  const fadeInLate = (card: HTMLElement) =>
    card.animate([{ opacity: 0 }, { opacity: 1 }], {
      id: CARD_MOTION_ID,
      duration: FADE_MS,
      delay: SLIDE_MS - FADE_MS,
      easing: SLIDE_EASING,
      fill: 'backwards'
    })

  const slideStartOf = (ticketId: string): SlideStart | null => {
    const runningSlide = slides.get(ticketId)
    if (runningSlide) {
      const { copy, cuts } = runningSlide
      const liftOpacity = Number(getComputedStyle(copy, '::after').opacity)
      return { place: copy.getBoundingClientRect(), cuts, liftOpacity }
    }
    const releasePlace = releasePlaces.get(ticketId)
    if (releasePlace) return { place: releasePlace, cuts: NO_CUTS, liftOpacity: 0 }
    const card = cardOf(ticketId)
    if (!card || !isOnScreen(card)) return null
    return { place: card.getBoundingClientRect(), cuts: cutsOf(card), liftOpacity: 0 }
  }

  const makeRoom = (oldTopByCard: Map<HTMLElement, number>) => {
    const remainingCards = [...oldTopByCard].filter(([card]) => card.isConnected)
    for (const [card] of remainingCards) cancelCardMotion(card)
    const distances = remainingCards.map(([card, oldTop]) => ({ card, distance: oldTop - card.getBoundingClientRect().top }))
    for (const { card, distance } of distances) {
      if (Math.abs(distance) < SMALLEST_VISIBLE_PX) continue
      const keyframes = [{ translate: `0 ${distance}px` }, { translate: '0 0' }]
      card.animate(keyframes, { id: CARD_MOTION_ID, duration: SLIDE_MS, easing: SLIDE_EASING })
    }
  }

  const releasedLast = (ticketIds: string[]) => {
    const notReleased = ticketIds.filter((ticketId) => !releasePlaces.has(ticketId))
    const released = [...releasePlaces.keys()].filter((ticketId) => ticketIds.includes(ticketId))
    return [...notReleased, ...released]
  }

  const focusedTicketId = () => document.activeElement?.closest<HTMLElement>('.ticket')?.dataset.ticketId

  const moveCards = async (movedIds: string[], changedLaneIds: Set<string>) => {
    const animates = motionIsAllowed()
    const focusedId = focusedTicketId()
    const startByTicketId = new Map<string, SlideStart | null>()
    const oldTopByCard = new Map<HTMLElement, number>()
    if (animates) {
      for (const ticketId of releasedLast(movedIds)) startByTicketId.set(ticketId, slideStartOf(ticketId))
      for (const card of [...changedLaneIds].flatMap(cardsInLane)) oldTopByCard.set(card, card.getBoundingClientRect().top)
    }
    for (const ticketId of movedIds) releasePlaces.delete(ticketId)

    await nextTick()
    movedIds.forEach(endSlide)
    if (focusedId && movedIds.includes(focusedId) && focusIsUnclaimed()) cardOf(focusedId)?.focus({ preventScroll: true })
    if (!animates) return
    if (!isDragging()) makeRoom(oldTopByCard)
    for (const [ticketId, start] of startByTicketId) {
      const card = cardOf(ticketId)
      if (!card || !isOnScreen(card)) continue
      if (start) startSlide(ticketId, card, start)
      else fadeInLate(card)
    }
  }

  const finishMotion = () => {
    for (const ticketId of [...slides.keys()]) endSlide(ticketId)
    boardElement.value?.querySelectorAll<HTMLElement>('.ticket').forEach(cancelCardMotion)
  }

  const releaseCards = (ticketIds: string[], place: Place) => {
    for (const ticketId of ticketIds) {
      releasePlaces.delete(ticketId)
      releasePlaces.set(ticketId, place)
    }
    return () => {
      for (const ticketId of ticketIds) {
        if (releasePlaces.get(ticketId) === place) releasePlaces.delete(ticketId)
      }
    }
  }

  watch(
    () => ({ key: boardKey(), laneIdByTicketId: new Map(tickets().map((ticket) => [ticket.id, ticket.laneId])) }),
    (current, previous) => {
      if (current.key !== previous.key) return finishMotion()
      const movedIds: string[] = []
      const changedLaneIds = new Set<string>()
      for (const [ticketId, laneId] of current.laneIdByTicketId) {
        const previousLaneId = previous.laneIdByTicketId.get(ticketId)
        if (previousLaneId === undefined || previousLaneId === laneId) continue
        movedIds.push(ticketId)
        changedLaneIds.add(previousLaneId).add(laneId)
      }
      if (movedIds.length > 0) void moveCards(movedIds, changedLaneIds)
    }
  )

  onBeforeUnmount(() => {
    finishMotion()
    cancelAnimationFrame(nextFrame)
  })

  return { finishMotion, releaseCards }
}
