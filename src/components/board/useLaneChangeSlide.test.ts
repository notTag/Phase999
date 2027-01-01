// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import type { Ticket } from '@/shared/projectTypes'
import { useLaneChangeSlide } from './useLaneChangeSlide'

const LANE_IDS = ['todo', 'doing', 'done']
const LANE_WIDTH = 300
const CARD_WIDTH = 280
const CARD_HEIGHT = 100
const LANE_HEIGHT = 450

const rectOf = (left: number, top: number, width: number, height: number) => new DOMRect(left, top, width, height)
const ticketIn = (id: string, laneId: string) => ({ id, laneId }) as Ticket

const scrollTopByLaneId = new Map<string, number>()
let boardWidth = 900
let progress = 0
let reducedMotion = false
let frames: FrameRequestCallback[] = []
let animations: FakeAnimation[] = []

class FakeAnimation {
  playState = 'running'
  id: string
  effect = { getComputedTiming: () => ({ progress }) }
  constructor(
    readonly element: Element,
    readonly keyframes: Keyframe[],
    readonly options: KeyframeAnimationOptions
  ) {
    this.id = options.id ?? ''
  }
  cancel() {
    this.playState = 'idle'
    animations = animations.filter((animation) => animation !== this)
  }
}

function fakeRect(this: HTMLElement) {
  if (this.classList.contains('ticket-slide')) {
    const [left, top] = this.style.translate.split(' ').map(parseFloat)
    return rectOf(left, top, parseFloat(this.style.width), CARD_HEIGHT)
  }
  const laneId = this.closest<HTMLElement>('[data-lane-id]')?.dataset.laneId
  if (!laneId) return rectOf(0, 0, boardWidth, LANE_HEIGHT)
  const laneLeft = LANE_IDS.indexOf(laneId) * LANE_WIDTH
  if (!this.classList.contains('ticket')) return rectOf(laneLeft, 0, CARD_WIDTH, LANE_HEIGHT)
  const index = [...this.parentElement!.children].indexOf(this)
  return rectOf(laneLeft, index * CARD_HEIGHT - (scrollTopByLaneId.get(laneId) ?? 0), CARD_WIDTH, CARD_HEIGHT)
}

const mountBoard = (initialTickets: Ticket[]) => {
  const tickets = ref(initialTickets)
  const boardKey = ref('project:main')
  const shownLaneIds = ref(LANE_IDS)
  const query = ref('')
  const dragging = ref(false)
  let slide!: ReturnType<typeof useLaneChangeSlide>
  const Board = defineComponent(() => {
    const boardElement = ref<HTMLElement | null>(null)
    slide = useLaneChangeSlide({
      boardElement,
      boardKey: () => boardKey.value,
      tickets: () => tickets.value,
      isDragging: () => dragging.value
    })
    const cardsOf = (laneId: string) =>
      tickets.value
        .filter((ticket) => ticket.laneId === laneId && ticket.id.includes(query.value))
        .map((ticket) =>
          h('article', { key: ticket.id, class: 'ticket', 'data-ticket-id': ticket.id, tabindex: 0 }, [h('input')])
        )
    const laneOf = (laneId: string) =>
      h('section', { key: laneId, 'data-lane-id': laneId }, [h('div', { class: 'lane-body' }, cardsOf(laneId))])
    return () => h('section', { ref: boardElement, class: 'board' }, shownLaneIds.value.map(laneOf))
  })
  const wrapper = mount(Board, { attachTo: document.body })
  const settle = async () => {
    await nextTick()
    await nextTick()
  }
  const moveTo = async (laneId: string, ...ticketIds: string[]) => {
    const moved = ticketIds.map((id) => ticketIn(id, laneId))
    tickets.value = [...tickets.value.filter((ticket) => !ticketIds.includes(ticket.id)), ...moved]
    await settle()
  }
  const card = (ticketId: string) => document.querySelector<HTMLElement>(`[data-ticket-id="${ticketId}"]`)!
  return { wrapper, tickets, boardKey, shownLaneIds, query, dragging, slide, settle, moveTo, card }
}

const copies = () => [...document.querySelectorAll<HTMLElement>('.ticket-slide')]
const placeOf = (element: HTMLElement) => {
  const { left, top } = element.getBoundingClientRect()
  return { left, top }
}
const drawAt = (nextProgress: number) => {
  progress = nextProgress
  if (progress >= 1) for (const animation of animations) animation.playState = 'finished'
  const dueFrames = frames
  frames = []
  dueFrames.forEach((draw) => draw(0))
}
const animationsOf = (element: Element, id: string) =>
  animations.filter((animation) => animation.element === element && animation.id === id)

describe('useLaneChangeSlide (#465)', () => {
  beforeEach(() => {
    scrollTopByLaneId.clear()
    boardWidth = 900
    progress = 0
    reducedMotion = false
    frames = []
    animations = []
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(fakeRect)
    vi.stubGlobal('requestAnimationFrame', (draw: FrameRequestCallback) => frames.push(draw))
    vi.stubGlobal('cancelAnimationFrame', () => (frames = []))
    vi.spyOn(window, 'matchMedia').mockImplementation(() => ({ matches: reducedMotion }) as MediaQueryList)
    const animatable = HTMLElement.prototype as unknown as Record<string, unknown>
    animatable.animate = function (this: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
      const animation = new FakeAnimation(this, keyframes, options)
      animations.push(animation)
      return animation
    }
    animatable.getAnimations = function (this: Element) {
      return animations.filter((animation) => animation.element === this)
    }
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it('slides a copy from the old place to the new one and hides the real card until it lands', async () => {
    const { wrapper, moveTo, card } = mountBoard([ticketIn('a', 'todo'), ticketIn('b', 'doing')])
    await moveTo('doing', 'a')
    const [copy] = copies()
    expect(placeOf(copy)).toEqual({ left: 0, top: 0 })
    expect(card('a').dataset.sliding).toBe('')
    expect(animationsOf(card('a'), '')[0].keyframes[0].opacity).toBe(0)
    drawAt(0.5)
    expect(placeOf(copy)).toEqual({ left: 150, top: 50 })
    drawAt(1)
    expect(copies()).toHaveLength(0)
    expect(card('a').dataset.sliding).toBeUndefined()
    expect(animationsOf(card('a'), '')).toHaveLength(0)
    expect(frames).toHaveLength(0)
    wrapper.unmount()
  })

  it('keeps the copy out of reach of clicks, focus, screen readers and card lookups', async () => {
    const { wrapper, moveTo } = mountBoard([ticketIn('a', 'todo')])
    await moveTo('done', 'a')
    const [copy] = copies()
    expect(copy.inert).toBe(true)
    expect(copy.getAttribute('aria-hidden')).toBe('true')
    expect(copy.dataset.ticketId).toBeUndefined()
    wrapper.unmount()
  })

  it('shows what the real card gains during the slide', async () => {
    const { wrapper, moveTo, card } = mountBoard([ticketIn('a', 'todo')])
    await moveTo('doing', 'a')
    card('a').append('agent running')
    await new Promise((resolve) => setTimeout(resolve))
    expect(copies()[0].textContent).toBe('agent running')
    expect(copies()[0].querySelectorAll('.ticket-slide-lift')).toHaveLength(1)
    wrapper.unmount()
  })

  it('follows the real card when its lane scrolls during the slide', async () => {
    const { wrapper, moveTo } = mountBoard([ticketIn('b', 'doing'), ticketIn('a', 'todo')])
    await moveTo('doing', 'a')
    scrollTopByLaneId.set('doing', 40)
    drawAt(0.5)
    expect(placeOf(copies()[0])).toEqual({ left: 150, top: 30 })
    wrapper.unmount()
  })

  it('removes the copy when its real card is scrolled out of view', async () => {
    const { wrapper, moveTo, card } = mountBoard([ticketIn('a', 'todo')])
    await moveTo('doing', 'a')
    scrollTopByLaneId.set('doing', 200)
    drawAt(0.5)
    expect(copies()).toHaveLength(0)
    expect(card('a').dataset.sliding).toBeUndefined()
    wrapper.unmount()
  })

  it('moves the other cards from where they were', async () => {
    const { wrapper, moveTo, card } = mountBoard([ticketIn('a', 'todo'), ticketIn('b', 'todo')])
    await moveTo('doing', 'a')
    const [gapClosing] = animationsOf(card('b'), 'lane-change-make-room')
    expect(gapClosing.keyframes).toEqual([{ translate: '0 100px' }, { translate: '0 0' }])
    wrapper.unmount()
  })

  it('slides several tickets together', async () => {
    const { wrapper, moveTo } = mountBoard([ticketIn('a', 'todo'), ticketIn('b', 'doing'), ticketIn('c', 'todo')])
    await moveTo('done', 'a', 'b', 'c')
    expect(copies().map(placeOf)).toEqual([
      { left: 0, top: 0 },
      { left: 300, top: 0 },
      { left: 0, top: 100 }
    ])
    wrapper.unmount()
  })

  it('starts at the release place once, with the dragged card on top', async () => {
    const { wrapper, slide, moveTo } = mountBoard([ticketIn('a', 'todo'), ticketIn('b', 'todo'), ticketIn('c', 'doing')])
    slide.releaseCards(['b', 'a'], rectOf(500, 200, CARD_WIDTH, CARD_HEIGHT))
    await moveTo('done', 'a', 'b')
    expect(copies().map(placeOf)).toEqual([
      { left: 500, top: 200 },
      { left: 500, top: 200 }
    ])
    drawAt(0.5)
    expect(copies().map(placeOf)).toEqual([
      { left: 550, top: 150 },
      { left: 550, top: 100 }
    ])
    drawAt(1)
    progress = 0
    await moveTo('todo', 'a')
    expect(placeOf(copies()[0])).toEqual({ left: 600, top: 0 })
    wrapper.unmount()
  })

  it('forgets a release place that moved nothing', async () => {
    const { wrapper, slide, moveTo } = mountBoard([ticketIn('a', 'todo')])
    const forgetRelease = slide.releaseCards(['a'], rectOf(500, 200, CARD_WIDTH, CARD_HEIGHT))
    forgetRelease()
    await moveTo('done', 'a')
    expect(placeOf(copies()[0])).toEqual({ left: 0, top: 0 })
    wrapper.unmount()
  })

  it('turns one copy from where it is on a second move', async () => {
    const { wrapper, moveTo } = mountBoard([ticketIn('a', 'todo'), ticketIn('b', 'doing')])
    await moveTo('doing', 'a')
    drawAt(0.5)
    progress = 0
    await moveTo('done', 'a')
    expect(copies().map(placeOf)).toEqual([{ left: 150, top: 50 }])
    drawAt(1)
    expect(copies()).toHaveLength(0)
    wrapper.unmount()
  })

  it('fades in when only the new place is on screen', async () => {
    const { wrapper, moveTo, card } = mountBoard([ticketIn('a', 'todo')])
    scrollTopByLaneId.set('todo', 200)
    await moveTo('doing', 'a')
    expect(copies()).toHaveLength(0)
    expect(animationsOf(card('a'), 'lane-change-fade')[0].options).toMatchObject({ delay: 150, duration: 150 })
    wrapper.unmount()
  })

  it('keeps a fade running when another ticket enters the lane', async () => {
    const { wrapper, slide, moveTo, card } = mountBoard([ticketIn('a', 'todo'), ticketIn('b', 'done')])
    scrollTopByLaneId.set('todo', 200)
    await moveTo('doing', 'a')
    await moveTo('doing', 'b')
    expect(animationsOf(card('a'), 'lane-change-fade')).toHaveLength(1)
    slide.finishMotion()
    expect(animationsOf(card('a'), 'lane-change-fade')).toHaveLength(0)
    wrapper.unmount()
  })

  it('flies nothing when the new place is off screen', async () => {
    const { wrapper, moveTo, card } = mountBoard([ticketIn('a', 'todo')])
    boardWidth = 400
    await moveTo('doing', 'a')
    expect(copies()).toHaveLength(0)
    expect(animationsOf(card('a'), 'lane-change-fade')).toHaveLength(0)
    wrapper.unmount()
  })

  it('clips the copy to match a landing place the lane cuts off', async () => {
    const { wrapper, moveTo } = mountBoard([ticketIn('b', 'doing'), ticketIn('a', 'todo')])
    scrollTopByLaneId.set('doing', 130)
    await moveTo('doing', 'a')
    drawAt(0.99999)
    const topInset = parseFloat(copies()[0].style.clipPath.replace('inset(', ''))
    expect(topInset).toBeCloseTo(30, 1)
    wrapper.unmount()
  })

  it('ignores filters, hidden lanes, new tickets, reorders and board switches', async () => {
    const { wrapper, tickets, boardKey, shownLaneIds, query, settle } = mountBoard([
      ticketIn('a', 'todo'),
      ticketIn('b', 'todo')
    ])
    query.value = 'b'
    await settle()
    query.value = ''
    await settle()
    shownLaneIds.value = ['doing', 'done']
    await settle()
    shownLaneIds.value = LANE_IDS
    await settle()
    tickets.value = [ticketIn('b', 'todo'), ticketIn('a', 'todo'), ticketIn('c', 'done')]
    await settle()
    boardKey.value = 'project:other'
    tickets.value = [ticketIn('b', 'doing'), ticketIn('a', 'done')]
    await settle()
    expect(animations).toHaveLength(0)
    expect(copies()).toHaveLength(0)
    wrapper.unmount()
  })

  it('ends running slides when the board switches or a drag starts', async () => {
    const { wrapper, boardKey, slide, settle, moveTo } = mountBoard([ticketIn('a', 'todo'), ticketIn('b', 'todo')])
    await moveTo('doing', 'a')
    boardKey.value = 'project:other'
    await settle()
    expect(copies()).toHaveLength(0)
    await moveTo('done', 'a')
    expect(copies()).toHaveLength(1)
    slide.finishMotion()
    expect(copies()).toHaveLength(0)
    expect(animations.filter((animation) => animation.playState === 'running' && animation.id)).toHaveLength(0)
    wrapper.unmount()
  })

  it('places the other cards at once while a ticket is dragged', async () => {
    const { wrapper, dragging, moveTo, card } = mountBoard([ticketIn('a', 'todo'), ticketIn('b', 'todo')])
    dragging.value = true
    await moveTo('doing', 'a')
    expect(copies()).toHaveLength(1)
    expect(animationsOf(card('b'), 'lane-change-make-room')).toHaveLength(0)
    wrapper.unmount()
  })

  it('with Reduce Motion only keeps the focus', async () => {
    reducedMotion = true
    const { wrapper, moveTo, card } = mountBoard([ticketIn('a', 'todo'), ticketIn('b', 'todo')])
    card('a').querySelector('input')!.focus()
    await moveTo('doing', 'a')
    expect(animations).toHaveLength(0)
    expect(document.activeElement).toBe(card('a'))
    wrapper.unmount()
  })

  it('leaves focus that is elsewhere alone', async () => {
    const { wrapper, moveTo, card } = mountBoard([ticketIn('a', 'todo'), ticketIn('b', 'todo')])
    card('b').focus()
    await moveTo('doing', 'a')
    expect(document.activeElement).toBe(card('b'))
    wrapper.unmount()
  })

  it('removes the copy when its real card goes away', async () => {
    const { wrapper, tickets, settle, moveTo } = mountBoard([ticketIn('a', 'todo')])
    await moveTo('doing', 'a')
    tickets.value = []
    await settle()
    drawAt(0.5)
    expect(copies()).toHaveLength(0)
    wrapper.unmount()
  })

  it('cleans up on unmount', async () => {
    const { wrapper, moveTo } = mountBoard([ticketIn('a', 'todo')])
    await moveTo('doing', 'a')
    wrapper.unmount()
    expect(copies()).toHaveLength(0)
    expect(frames).toHaveLength(0)
  })
})
