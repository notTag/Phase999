import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toRaw } from 'vue'

import { api } from '@/stores/projectsApiMock'
import { flushLaunches, mockEntityWrites, openedInProject, PROJECT_PATH, stateWithTicketIn } from '@/stores/projectsStoreHarness'
import { autoRunKey } from '@/shared/launchProblem'
import type { Phase999State, SwimLane, Ticket } from '@/shared/projectTypes'

vi.mock('@/services/phase999Api', async () => ({ phase999Api: (await import('@/stores/projectsApiMock')).api }))

const { useProjectsStore } = await import('@/stores/projects')

const DEVELOPMENT: SwimLane = { id: 'in-development', name: 'In Development', agentPrompt: 'Build it.', agentFilePath: '', autoRunTerminalId: 'iterm2', fullAuto: true }
const DONE: SwimLane = { id: 'done', name: 'Done', agentPrompt: '', agentFilePath: '', closesTicket: true }

const ticket = (number: number, laneId: string, extra: Partial<Ticket> = {}): Ticket => ({
  id: `t${number}`,
  number,
  laneId,
  title: `Ticket ${number}`,
  description: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  fullAuto: true,
  ...extra
})

const stateWith = (...tickets: Ticket[]): Phase999State => {
  const state = stateWithTicketIn('prd')
  const [idea, prd] = state.boards![PROJECT_PATH].lanes
  return { ...state, boards: { [PROJECT_PATH]: { lanes: [idea, prd, DEVELOPMENT, DONE], tickets: structuredClone(tickets) } } }
}

const launchedNumbers = () =>
  api.autoRunLane.mock.calls.flatMap(([, , launches]) => (launches as { number: number }[]).map(({ number }) => number))
const settle = async () => {
  for (let round = 0; round < 6; round += 1) await flushLaunches()
}
const storedTicket = (number: number) =>
  useProjectsStore().state.boards![PROJECT_PATH].tickets.find((candidate) => candidate.number === number)

const openStore = (...tickets: Ticket[]) => {
  const store = useProjectsStore()
  store.state = stateWith(...tickets)
  store.loaded = true
  return store
}
const refreshTo = async (...tickets: Ticket[]) => {
  api.refreshProjectState.mockResolvedValue(stateWith(...tickets))
  await useProjectsStore().refresh()
  await settle()
}

beforeEach(() => {
  vi.clearAllMocks()
  setActivePinia(createPinia())
  mockEntityWrites()
  api.autoRunLane.mockImplementation(openedInProject)
  api.terminalTabsAlive.mockResolvedValue([])
})

describe('#392 held tickets', () => {
  it('get no agent and no error when they enter the lane', async () => {
    const store = openStore(ticket(1, 'prd'), ticket(2, 'prd', { waitsFor: [1] }))
    await refreshTo(ticket(1, 'prd'), ticket(2, 'in-development', { waitsFor: [1] }))
    expect(launchedNumbers()).toEqual([])
    expect(store.error).toBeNull()
    expect(store.notice).toBe('Full auto held #2 (waits for #1)')
  })

  it('get no agent from the Start and Retry path either', async () => {
    const store = openStore(ticket(1, 'prd'), ticket(2, 'in-development', { waitsFor: [1] }))
    await store.startLaneAgent(PROJECT_PATH, 't2')
    await settle()
    expect(launchedNumbers()).toEqual([])
    expect(store.launching).toEqual({})
  })

  it('lose a hold lane that is deleted', async () => {
    const store = openStore(ticket(1, 'prd'), ticket(2, 'idea', { waitsFor: [1], holdLaneId: 'prd' }))
    await store.removeLane(PROJECT_PATH, 'prd')
    expect(storedTicket(2)).toMatchObject({ waitsFor: [1], holdLaneId: undefined })
  })

  it('run as usual in lanes before the hold lane', async () => {
    openStore(ticket(1, 'idea'), ticket(2, 'idea', { waitsFor: [1] }))
    await refreshTo(ticket(1, 'idea'), ticket(2, 'prd', { waitsFor: [1] }))
    expect(launchedNumbers()).toEqual([2])
  })
})

describe('#392 a finished wait', () => {
  const waiting = ticket(2, 'in-development', { waitsFor: [1] })

  it('starts the held agent once, and only the next one in a chain', async () => {
    const last = ticket(3, 'in-development', { waitsFor: [2] })
    openStore(ticket(1, 'prd'), waiting, last)
    await refreshTo(ticket(1, 'done'), waiting, last)
    expect(launchedNumbers()).toEqual([2])
    expect(storedTicket(2)?.waitsFor).toBeUndefined()
    expect(storedTicket(3)?.waitsFor).toEqual([2])
    await refreshTo(ticket(1, 'done'), toRaw(storedTicket(2)!), last)
    expect(launchedNumbers()).toEqual([2])
  })

  it('starts one agent when the move and the finish arrive together', async () => {
    openStore(ticket(1, 'prd'), ticket(2, 'prd', { waitsFor: [1] }))
    await refreshTo(ticket(1, 'done'), waiting)
    expect(launchedNumbers()).toEqual([2])
  })

  it('starts the agent on load when it finished while the app was closed', async () => {
    api.getProjectState.mockResolvedValue(stateWith(ticket(1, 'done'), waiting))
    await useProjectsStore().load()
    await settle()
    expect(launchedNumbers()).toEqual([2])
  })

  it('starts nothing in a window that lost the claim', async () => {
    openStore(ticket(1, 'prd'), waiting)
    api.settleTicketWait.mockResolvedValue(null)
    await refreshTo(ticket(1, 'done'), waiting)
    expect(api.settleTicketWait).toHaveBeenCalledWith('t2', [1], [])
    expect(launchedNumbers()).toEqual([])
  })

  it('only drops the finished ticket while others are awaited', async () => {
    const waitingForTwo = ticket(3, 'in-development', { waitsFor: [1, 2] })
    openStore(ticket(1, 'prd'), ticket(2, 'prd'), waitingForTwo)
    await refreshTo(ticket(1, 'done'), ticket(2, 'prd'), waitingForTwo)
    expect(storedTicket(3)?.waitsFor).toEqual([2])
    expect(launchedNumbers()).toEqual([])
  })

  it('starts nothing in an earlier lane or without Full auto', async () => {
    const early = ticket(2, 'prd', { waitsFor: [1] })
    const manual = ticket(3, 'in-development', { waitsFor: [1], fullAuto: false })
    const store = openStore(ticket(1, 'prd'), early, manual)
    await refreshTo(ticket(1, 'done'), early, manual)
    expect(launchedNumbers()).toEqual([])
    expect([storedTicket(2)?.waitsFor, storedTicket(3)?.waitsFor]).toEqual([undefined, undefined])
    expect(store.notice).toBe('#1 is finished. #3 is ready to run.')
  })

  it('starts the agent after the awaited ticket is deleted', async () => {
    const store = openStore(ticket(1, 'prd'), waiting)
    await store.removeTicket(PROJECT_PATH, 't1')
    await settle()
    expect(launchedNumbers()).toEqual([2])
  })
})

describe('#392 checks that overlap', () => {
  const waiting = ticket(2, 'in-development', { waitsFor: [1] })
  const holdNextRefresh = () => {
    let answer: (state: Phase999State) => void = () => undefined
    api.refreshProjectState.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    return (...tickets: Ticket[]) => answer(stateWith(...tickets))
  }

  it('start a ticket that a queued refresh moves into the hold lane', async () => {
    const store = openStore(ticket(1, 'prd'), ticket(2, 'prd', { waitsFor: [1] }))
    const answerRefresh = holdNextRefresh()
    const finishing = store.updateTicket(PROJECT_PATH, 't1', { laneId: 'done' })
    const refreshing = store.refresh()
    await settle()
    answerRefresh(ticket(1, 'done'), waiting)
    await Promise.all([finishing, refreshing])
    await settle()
    expect(launchedNumbers()).toEqual([2])
  })

  it('release a ticket whose two awaited tickets finish one after the other', async () => {
    const waitingForTwo = ticket(3, 'in-development', { waitsFor: [1, 2] })
    const store = openStore(ticket(1, 'prd'), ticket(2, 'prd'), waitingForTwo)
    const answerRefresh = holdNextRefresh()
    const finishing = store.updateTicket(PROJECT_PATH, 't1', { laneId: 'done' })
    const refreshing = store.refresh()
    await settle()
    answerRefresh(ticket(1, 'done'), ticket(2, 'done'), waitingForTwo)
    await Promise.all([finishing, refreshing])
    await settle()
    expect(storedTicket(3)?.waitsFor).toBeUndefined()
    expect(launchedNumbers()).toEqual([3])
  })

  it('leave a wait alone that was extended after the check', async () => {
    const alsoWaiting = ticket(3, 'in-development', { waitsFor: [1] })
    const store = openStore(ticket(1, 'prd'), waiting, alsoWaiting, ticket(5, 'prd'))
    const answerClaim = api.settleTicketWait.getMockImplementation()!
    api.settleTicketWait.mockImplementationOnce(async (...claim: unknown[]) => {
      storedTicket(3)!.waitsFor = [1, 5]
      return answerClaim(...claim)
    })
    await store.updateTicket(PROJECT_PATH, 't1', { laneId: 'done' })
    await settle()
    expect(launchedNumbers()).toEqual([2])
    expect(storedTicket(3)?.waitsFor).toContain(5)
  })
})

describe('#392 waits and other edits', () => {
  it('Run keeps the wait while the lane is still launching', async () => {
    const store = openStore(ticket(1, 'prd'), ticket(2, 'in-development', { waitsFor: [1] }))
    store.autoRunning[autoRunKey(PROJECT_PATH, 'in-development')] = true
    expect(await store.endWaitForRun(PROJECT_PATH, storedTicket(2)!)).toBe(false)
    expect(storedTicket(2)?.waitsFor).toEqual([1])
    expect(store.notice).toContain('still waits')
  })

  it('a clone waits for nothing', async () => {
    const store = openStore(ticket(1, 'prd'), ticket(2, 'prd', { waitsFor: [1], holdLaneId: 'prd' }))
    await store.cloneTicket(PROJECT_PATH, 't2')
    const [, cloned] = api.createTicket.mock.calls[0]
    expect([cloned.waitsFor, cloned.holdLaneId]).toEqual([undefined, undefined])
  })

  it('clearing a wait by hand starts nothing', async () => {
    const store = openStore(ticket(1, 'prd'), ticket(2, 'in-development', { waitsFor: [1] }))
    await store.updateTicket(PROJECT_PATH, 't2', { waitsFor: undefined })
    await settle()
    expect(launchedNumbers()).toEqual([])
  })

  it('Run on a held ticket claims the wait, and does nothing when the claim is lost', async () => {
    const store = openStore(ticket(1, 'prd'), ticket(2, 'in-development', { waitsFor: [1] }))
    api.settleTicketWait.mockResolvedValueOnce(null)
    expect(await store.endWaitForRun(PROJECT_PATH, storedTicket(2)!)).toBe(false)
    expect(store.notice).toContain("didn't start it")
    expect(await store.endWaitForRun(PROJECT_PATH, storedTicket(2)!)).toBe(true)
    expect(storedTicket(2)?.waitsFor).toBeUndefined()
  })
})
