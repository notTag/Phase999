import { once } from 'node:events'
import { createServer, request as httpRequest, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Phase999State, Question } from '../../src/shared/projectTypes.js'
import { ApiClient, apiConnectionOf } from './apiClient.js'
import type { ApiStorage } from './apiStorage.js'
import type { WorkflowPromptFiles } from './stateRepository.js'
import { openApiStorage, prepareUserData, testServer } from './testing/backends.js'
import { freshUserDataPath, stateWithBoard } from './testing/boards.js'

type Intercept = (request: IncomingMessage, response: ServerResponse, forward: () => void) => void

const forward: Intercept = (_request, _response, pass) => pass()

const withinTenSeconds = { timeout: 10_000 }

const requestLimits = () => {
  let latestLimit = new AbortController()
  vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
    latestLimit = new AbortController()
    return latestLimit.signal
  })
  return { runOut: () => latestLimit.abort(new DOMException('The operation timed out.', 'TimeoutError')) }
}

describe('the app on the API (#341)', () => {
  let proxy: Server | undefined

  afterEach(() => {
    vi.restoreAllMocks()
    proxy?.closeAllConnections()
    proxy?.close()
    proxy = undefined
  })

  const openProxy = async () => {
    const interception = { intercept: forward }
    proxy = createServer((request, response) => {
      const pass = () => {
        const target = new URL(request.url ?? '/', testServer().url)
        const outgoing = httpRequest(target, { method: request.method, headers: request.headers }, (answer) => {
          response.writeHead(answer.statusCode ?? 502, answer.headers)
          answer.pipe(response)
        })
        outgoing.on('error', () => response.destroy())
        response.on('close', () => outgoing.destroy())
        request.pipe(outgoing)
      }
      interception.intercept(request, response, pass)
    }).listen(0, '127.0.0.1')
    await once(proxy, 'listening')
    const url = `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`
    return { url, interception }
  }

  const seededWindow = async (url?: string) => {
    const onExternalChange = vi.fn()
    const window = openApiStorage({ onExternalChange }, url)
    const state = await window.saveState(stateWithBoard())
    const projectPath = state.snapshot.projects[0].path
    onExternalChange.mockClear()
    return { window, state, projectPath, onExternalChange }
  }

  const ticketIn = async (storage: ApiStorage, projectPath: string, id: string) => {
    const state = await storage.peekState()
    return state.boards![projectPath].tickets.find((ticket) => ticket.id === id)!
  }

  const withTitle = (state: Phase999State, projectPath: string, id: string, title: string): Phase999State => {
    const board = state.boards![projectPath]
    const tickets = board.tickets.map((ticket) => (ticket.id === id ? { ...ticket, title } : ticket))
    return { ...state, boards: { ...state.boards, [projectPath]: { ...board, tickets } } }
  }

  const isStateSave = (request: IncomingMessage) => request.url === '/v1/state/changes'

  it("tells an open window at once about another client's write, and ignores its own", async () => {
    const { window, onExternalChange } = await seededWindow()
    await window.updateTicket('ticket-a', { title: 'Mine' })
    await window.setSetting('theme', 'nord')
    expect(onExternalChange).not.toHaveBeenCalled()
    expect(window.hasExternalChanges()).toBe(false)

    await openApiStorage().updateTicket('ticket-a', { title: 'Theirs' })

    await vi.waitFor(() => expect(onExternalChange).toHaveBeenCalledOnce(), withinTenSeconds)
    expect(window.hasExternalChanges()).toBe(true)
    await window.getState()
    expect(window.hasExternalChanges()).toBe(false)
  })

  it('#392 gives a finished wait to one of two windows', async () => {
    const { window, projectPath } = await seededWindow()
    const created = await window.createTicket(projectPath, {
      id: 'ticket-waiting',
      laneId: 'unassigned',
      title: 'Waits',
      description: '',
      createdAt: '2026-01-01T00:00:00.000Z'
    })
    const { number: awaitedNumber } = await ticketIn(window, projectPath, 'ticket-a')
    await window.updateTicket(created.id, { waitsFor: [awaitedNumber], holdLaneId: 'unassigned' })
    const claims = await Promise.all([window, openApiStorage()].map((client) => client.settleTicketWait(created.id, [awaitedNumber], [])))
    expect(claims.filter((claim) => claim !== null)).toHaveLength(1)
    const cleared = await ticketIn(window, projectPath, created.id)
    expect([cleared.waitsFor, cleared.holdLaneId]).toEqual([undefined, undefined])
  })

  it.each([404, 405])('#475 treats a server without the locked list (HTTP %i) as having no locked copies', async (status) => {
    const { url, interception } = await openProxy()
    const { window, projectPath } = await seededWindow(url)
    interception.intercept = (request, response, pass) => {
      if (request.url === '/v1/workflow-store/updates') {
        response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ [projectPath]: ['behind'] }))
        return
      }
      if (request.url !== '/v1/workflow-store/locked-updates') return pass()
      response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: { message: 'no such route' } }))
    }

    expect(await window.boardsWithWorkflowUpdates()).toEqual([projectPath])
    expect(await window.outdatedLinkedWorkflowIds(projectPath)).toEqual(['behind'])
    expect(await window.outdatedLockedWorkflowIds(projectPath)).toEqual([])
  })

  describe('#441 start requests', () => {
    const firstRequest = { id: 'request-1', laneId: 'unassigned' }
    const secondRequest = { id: 'request-2', laneId: 'unassigned' }
    const refusal = { ...firstRequest, reason: 'The branch is in use' }

    it('gives a request to one of two windows', async () => {
      const { window, projectPath } = await seededWindow()
      await window.updateTicket('ticket-a', { startRequest: firstRequest })
      const windows = [window, openApiStorage()]
      const claims = await Promise.all(windows.map((client) => client.claimStartRequest('ticket-a', firstRequest.id)))
      expect(claims.filter((claim) => claim !== null)).toHaveLength(1)
      expect((await ticketIn(window, projectPath, 'ticket-a')).startRequest).toBeUndefined()
    })

    it('keeps a newer request through an old claim and a late refusal', async () => {
      const { window, projectPath } = await seededWindow()
      expect(await window.saveStartRefusal('ticket-a', refusal)).toMatchObject({ startRefusal: refusal })
      await openApiStorage().updateTicket('ticket-a', { startRequest: secondRequest })
      expect(await window.claimStartRequest('ticket-a', firstRequest.id)).toBeNull()
      expect(await window.saveStartRefusal('ticket-a', refusal)).toBeNull()
      const stored = await ticketIn(window, projectPath, 'ticket-a')
      expect([stored.startRequest, stored.startRefusal]).toEqual([secondRequest, undefined])
    })

    it('returns null for a deleted ticket', async () => {
      const { window } = await seededWindow()
      await window.deleteTicket('ticket-a')
      expect(await window.claimStartRequest('ticket-a', firstRequest.id)).toBeNull()
      expect(await window.saveStartRefusal('ticket-a', refusal)).toBeNull()
    })

    it('shows an outside request on the next refresh and keeps it through a stale save', async () => {
      const { window, state, projectPath } = await seededWindow()
      await openApiStorage().updateTicket('ticket-a', { startRequest: firstRequest })
      await vi.waitFor(() => expect(window.hasExternalChanges()).toBe(true), withinTenSeconds)
      await window.saveState(withTitle(state, projectPath, 'ticket-a', 'Renamed'))
      expect(await ticketIn(window, projectPath, 'ticket-a')).toMatchObject({ title: 'Renamed', startRequest: firstRequest })
    })
  })

  describe('#450 questions', () => {
    const askOver = async (projectPath: string, question = 'Which one?') => {
      const userDataPath = freshUserDataPath()
      prepareUserData(userDataPath)
      const agent = new ApiClient(apiConnectionOf({ backend: 'api', url: testServer().url, cliPath: '' }, userDataPath))
      const body = { project: projectPath, ticketId: 'ticket-a', asker: 'ticket-agent', question }
      return agent.send<Question>('POST', '/v1/questions', { body })
    }

    it('keep one of two answers sent at once and give it to the other window', async () => {
      const { window, projectPath } = await seededWindow()
      const { id } = await askOver(projectPath)
      const answers = await Promise.all([window, openApiStorage()].map((client, index) => client.answerQuestion(id, ` answer ${index}\n`)))
      const [kept] = answers.filter((answer) => answer?.changed)
      expect(answers.filter((answer) => answer?.changed)).toHaveLength(1)
      expect(answers.map((answer) => answer?.question)).toEqual([kept!.question, kept!.question])
      expect(await window.listQuestions(projectPath)).toEqual([kept!.question])
    })

    it('reach an open window, survive its save, and reopen after a move', async () => {
      const { window, state, projectPath } = await seededWindow()
      const text = ' "a" \'b\'\r\n$(id) `id` <b>&\u2028✓ '
      const asked = await askOver(projectPath, text)
      expect(asked.question).toBe(text)
      await vi.waitFor(() => expect(window.hasExternalChanges()).toBe(true))
      await window.saveState(withTitle(state, projectPath, 'ticket-a', 'Renamed'))
      expect(await window.listQuestions(projectPath)).toEqual([asked])
      expect(await window.reopenQuestion(asked.id)).toEqual({ changed: false, question: asked })
      const move = window.updateTicket('ticket-a', { laneId: 'prd' })
      expect(await window.listQuestions(projectPath)).toMatchObject([{ state: 'over', overReason: 'moved' }])
      await move
      expect(await window.answerQuestion(asked.id, 'Late')).toMatchObject({ changed: false, question: { state: 'over' } })
      expect(await window.reopenQuestion(asked.id)).toEqual({ changed: true, question: asked })
    })

    it('are null once gone, and a blank answer is refused', async () => {
      const { window, projectPath } = await seededWindow()
      const { id } = await askOver(projectPath)
      await expect(window.answerQuestion(id, ' \n')).rejects.toThrow("answer must be text that isn't blank")
      expect(await window.answerQuestion('gone', 'x')).toBeNull()
      expect(await window.reopenQuestion('gone')).toBeNull()
    })
  })

  it('keeps the change marked until it is read, so the poll can retry while the user types', async () => {
    const { window, projectPath } = await seededWindow()
    await openApiStorage().updateTicket('ticket-a', { title: 'Theirs' })
    await vi.waitFor(() => expect(window.hasExternalChanges()).toBe(true), withinTenSeconds)
    await window.scanDirectories()
    await window.peekState()
    expect(window.hasExternalChanges()).toBe(true)
    const state = await window.getState()
    expect(state.boards?.[projectPath].tickets[0].title).toBe('Theirs')
    expect(window.hasExternalChanges()).toBe(false)
  })

  it('does not lose a change that lands while the state is being read', async () => {
    const { url, interception } = await openProxy()
    const { window } = await seededWindow(url)
    interception.intercept = (request, response, pass) => {
      if (request.url !== '/v1/state') return pass()
      const end = response.end.bind(response)
      response.end = ((...args: Parameters<typeof end>) => {
        const changeArrives = async () => {
          await openApiStorage().updateTicket('ticket-a', { title: 'Meanwhile' })
          await vi.waitFor(() => expect(window.hasExternalChanges()).toBe(true), withinTenSeconds)
        }
        const answer = () => void end(...args)
        void changeArrives().then(answer, answer)
        return response
      }) as typeof response.end
      pass()
    }
    await window.getState()
    expect(window.hasExternalChanges()).toBe(true)
  })

  it('marks the change again when the read fails', async () => {
    const { url, interception } = await openProxy()
    const { window } = await seededWindow(url)
    interception.intercept = (request, response, pass) =>
      request.url === '/v1/state' ? void response.writeHead(500).end('{}') : pass()
    await expect(window.getState()).rejects.toThrow('The server returned an error (HTTP 500).')
    expect(window.hasExternalChanges()).toBe(true)
  })

  it('reconnects after a server restart and asks for a reload', async () => {
    const { window, onExternalChange, projectPath } = await seededWindow()
    await testServer().stop()
    await vi.waitFor(async () => {
      await expect(window.scanDirectories()).rejects.toThrow('The server could not be reached')
    }, withinTenSeconds)
    expect(window.hasExternalChanges()).toBe(false)

    await testServer().start()
    await openApiStorage().updateTicket('ticket-a', { title: 'While away' })
    await vi.waitFor(() => expect(onExternalChange).toHaveBeenCalled(), withinTenSeconds)
    expect(window.hasExternalChanges()).toBe(true)
    expect((await window.getState()).boards?.[projectPath].tickets[0].title).toBe('While away')
  })

  it('sends a timed-out save once, then reloads', async () => {
    const { url, interception } = await openProxy()
    const { window, state, projectPath, onExternalChange } = await seededWindow(url)
    const limits = requestLimits()
    let sentSaves = 0
    interception.intercept = (request, response, pass) => {
      if (!isStateSave(request)) return pass()
      sentSaves += 1
      response.end = (() => {
        limits.runOut()
        return response
      }) as typeof response.end
      pass()
    }
    const renamed = withTitle(state, projectPath, 'ticket-a', 'Renamed')
    await expect(window.saveState(renamed)).rejects.toThrow('The server did not answer within 30 seconds.')
    expect(sentSaves).toBe(1)
    expect(onExternalChange).toHaveBeenCalled()
    expect(window.hasExternalChanges()).toBe(true)
    interception.intercept = forward

    await openApiStorage().updateTicket('ticket-a', { title: 'Theirs' })
    await window.saveState({ ...state, themeId: 'nord' })
    expect((await ticketIn(window, projectPath, 'ticket-a')).title).toBe('Theirs')
  })

  it("keeps another client's edit when a save is made while the window is reloading", async () => {
    const { url, interception } = await openProxy()
    const { window, state, projectPath } = await seededWindow(url)
    await openApiStorage().updateTicket('ticket-a', { title: 'Theirs' })
    let saveWhileReading: Promise<Phase999State> | undefined
    interception.intercept = (request, _response, pass) => {
      if (request.url === '/v1/state') saveWhileReading ??= window.saveState({ ...state, themeId: 'nord' })
      pass()
    }
    await window.getState()
    const saved = await saveWhileReading!
    expect(saved.themeId).toBe('nord')
    expect(saved.boards![projectPath].tickets.find(({ id }) => id === 'ticket-a')!.title).toBe('Theirs')
  })

  it('finishes the old page\'s save after a reload without giving the new page a baseline', async () => {
    const { window, state, projectPath } = await seededWindow()
    await openApiStorage().updateTicket('ticket-a', { title: 'Theirs' })
    const oldPageSave = window.saveState({ ...state, themeId: 'nord' })
    const oldPageRead = window.getState()
    window.dropBaseline()
    await Promise.all([oldPageSave, oldPageRead])
    expect(window.hasBaseline).toBe(false)
    expect((await ticketIn(window, projectPath, 'ticket-a')).title).toBe('Theirs')
    expect((await window.getState()).themeId).toBe('nord')
    expect(window.hasBaseline).toBe(true)
  })

  it('settles only after every write has been answered, even once closed', async () => {
    const { url, interception } = await openProxy()
    const { window, projectPath } = await seededWindow(url)
    const heldWrites: (() => void)[] = []
    interception.intercept = (_request, _response, pass) => void heldWrites.push(pass)
    void window.updateTicket('ticket-a', { title: 'First' })
    void window.updateTicket('ticket-a', { title: 'Last' })
    const whenSettled = vi.fn()
    const settled = window.settled().then(whenSettled)
    window.close()
    for (const writeCount of [1, 2]) {
      await vi.waitFor(() => expect(heldWrites).toHaveLength(writeCount), withinTenSeconds)
      expect(whenSettled).not.toHaveBeenCalled()
      heldWrites[writeCount - 1]()
    }
    await settled
    expect((await ticketIn(openApiStorage(), projectPath, 'ticket-a')).title).toBe('Last')
  })

  it("keeps another client's edit when two saves from one window overlap", async () => {
    const { url, interception } = await openProxy()
    const { window, state, projectPath } = await seededWindow(url)
    let sentSaves = 0
    interception.intercept = (request, _response, pass) => {
      const isSecondSave = isStateSave(request) && ++sentSaves === 2
      if (!isSecondSave) return pass()
      void openApiStorage().updateTicket('ticket-a', { title: 'Theirs' }).then(pass)
    }
    const renamed = withTitle(state, projectPath, 'ticket-a', 'Renamed')
    await Promise.all([window.saveState(renamed), window.saveState({ ...renamed, themeId: 'nord' })])
    expect(sentSaves).toBe(2)
    expect((await ticketIn(window, projectPath, 'ticket-a')).title).toBe('Theirs')
  })

  const promptFiles = (): Required<WorkflowPromptFiles> => ({
    read: (lanes) => Object.fromEntries(lanes.map(({ id }) => [id, { agent: `# ${id}`, orchestrator: '' }])),
    write: vi.fn(() => ({})),
    keepWritten: vi.fn()
  })

  it('refuses prompts written for a store entry that changed meanwhile, without keeping the files', async () => {
    const { url, interception } = await openProxy()
    const { window, projectPath } = await seededWindow(url)
    await window.publishLane(projectPath, 'prd', promptFiles())
    const [entry] = await window.listLaneStore()
    await window.deleteSwimLane(projectPath, 'prd')
    let addCalls = 0
    interception.intercept = (request, _response, pass) => {
      const isSecondAdd = request.url?.endsWith('/add') && ++addCalls === 2
      if (!isSecondAdd) return pass()
      const other = openApiStorage()
      void other
        .laneStoreHistory(entry.id)
        .then(([current]) => other.restoreLaneStoreVersion(projectPath, entry.id, current.id))
        .then(pass)
    }
    const files = promptFiles()
    await expect(window.addLaneFromStore(projectPath, entry.id, files)).rejects.toThrow('changed while the prompts were written')
    expect(files.write).toHaveBeenCalledOnce()
    expect(files.keepWritten).not.toHaveBeenCalled()
    expect(await window.lane(projectPath, 'prd')).toBeUndefined()
  })

  it('keeps the files of a store write that was saved, even when the reload after it fails', async () => {
    const { url, interception } = await openProxy()
    const { window, projectPath } = await seededWindow(url)
    await window.publishLane(projectPath, 'prd', promptFiles())
    const [entry] = await window.listLaneStore()
    await window.deleteSwimLane(projectPath, 'prd')
    interception.intercept = (request, response, pass) =>
      request.url === '/v1/state' ? void response.writeHead(500).end('{}') : pass()
    const files = promptFiles()
    await expect(window.addLaneFromStore(projectPath, entry.id, files)).rejects.toThrow('HTTP 500')
    expect(files.keepWritten).toHaveBeenCalledOnce()
    expect(await window.lane(projectPath, 'prd')).toMatchObject({ id: 'prd' })
  })

  const loseAnswersTo = (interception: { intercept: Intercept }, isLost: (request: IncomingMessage) => boolean) => {
    const limits = requestLimits()
    interception.intercept = (request, response, pass) => {
      if (isLost(request)) {
        response.write = () => true
        response.end = (() => {
          limits.runOut()
          return response
        }) as typeof response.end
      }
      pass()
    }
  }

  const neverDeliver = (interception: { intercept: Intercept }, isUndelivered: (request: IncomingMessage) => boolean) => {
    const limits = requestLimits()
    interception.intercept = (request, _response, pass) => (isUndelivered(request) ? limits.runOut() : pass())
  }

  it('keeps the files of a store write that was saved but whose answer was lost', async () => {
    const { url, interception } = await openProxy()
    const { window, projectPath } = await seededWindow(url)
    await window.publishLane(projectPath, 'prd', promptFiles())
    const [entry] = await window.listLaneStore()
    await window.deleteSwimLane(projectPath, 'prd')
    let addCalls = 0
    loseAnswersTo(interception, (request) => Boolean(request.url?.endsWith('/add')) && ++addCalls === 2)
    const files = promptFiles()
    await expect(window.addLaneFromStore(projectPath, entry.id, files)).rejects.toThrow('did not answer')
    expect(files.keepWritten).toHaveBeenCalledOnce()
    expect(await window.lane(projectPath, 'prd')).toMatchObject({ id: 'prd' })
  })

  it('puts the files back when a store write never reached the server', async () => {
    const { url, interception } = await openProxy()
    const { window, projectPath } = await seededWindow(url)
    await window.publishLane(projectPath, 'prd', promptFiles())
    const [entry] = await window.listLaneStore()
    await window.deleteSwimLane(projectPath, 'prd')
    let addCalls = 0
    neverDeliver(interception, (request) => Boolean(request.url?.endsWith('/add')) && ++addCalls === 2)
    const files = promptFiles()
    await expect(window.addLaneFromStore(projectPath, entry.id, files)).rejects.toThrow('did not answer')
    expect(files.keepWritten).not.toHaveBeenCalled()
  })

  it.each([
    ['keeps', true],
    ['does not keep', false]
  ])('%s the copied prompts of a clone whose answer was lost when it was saved: %s', async (_name, isSaved) => {
    const { url, interception } = await openProxy()
    const { window, projectPath } = await seededWindow(url)
    const isClone = (request: IncomingMessage) => request.method === 'POST' && request.url === '/v1/workflows'
    if (isSaved) loseAnswersTo(interception, isClone)
    else neverDeliver(interception, isClone)
    const copies = { prd: { agentFilePath: '/copy/agent.md', orchestratorFilePath: '/copy/orchestrator.md' } }
    const whenSaved = vi.fn()
    await expect(window.cloneWorkflow(projectPath, 'Copy', () => copies, whenSaved)).rejects.toThrow('did not answer')
    expect(whenSaved).toHaveBeenCalledTimes(isSaved ? 1 : 0)
  })

  it('names the tickets it deleted forever when the first answer was lost (#449)', async () => {
    const { url, interception } = await openProxy()
    const { window, projectPath } = await seededWindow(url)
    await window.deleteTicket('ticket-a')
    let deleteCalls = 0
    loseAnswersTo(interception, (request) => request.url === '/v1/trash/delete' && ++deleteCalls === 1)
    expect(await window.deleteTrashedTickets(['ticket-a', 'ticket-b'])).toEqual(['ticket-a'])
    expect(deleteCalls).toBe(2)
    expect(await window.listTrash(projectPath)).toEqual([])
  })

  it('lets a window see a release made by the startup client', async () => {
    const { window, state, projectPath } = await seededWindow()
    const board = state.boards![projectPath]
    const releaseLanes = ['in-dev', 'in-production'].map((id) => ({ id, name: id, agentPrompt: '', agentFilePath: '' }))
    const lanes = [...board.lanes, ...releaseLanes]
    const tickets = board.tickets.map((ticket) => ({ ...ticket, laneId: 'in-dev' }))
    await window.saveState({ ...state, boards: { [projectPath]: { ...board, lanes, tickets } } })
    await openApiStorage().moveReleasedTickets(projectPath, ['ticket-a'], '1.2.3')
    await vi.waitFor(() => expect(window.hasExternalChanges()).toBe(true), withinTenSeconds)
    expect(await ticketIn(window, projectPath, 'ticket-a')).toMatchObject({ laneId: 'in-production', version: '1.2.3' })
  })
})
