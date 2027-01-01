import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  createSeedState,
  getBoard,
  GITHUB_OUTAGE_MESSAGE,
  type ProjectRecord,
  type Phase999State,
  type Ticket
} from '@/shared/projectTypes'
import { failEverySave } from '@/stores/failingSaves'
import { useProjectsStore } from '@/stores/projects'
import { api, offlineError } from '@/stores/projectsApiMock'
import {
  flushLaunches,
  mockEntityWrites,
  openedInProject,
  PROJECT_PATH,
  stateWithTicketIn, ticketLaunches } from '@/stores/projectsStoreHarness'

vi.mock('@/services/phase999Api', async () => ({
  phase999Api: (await import('@/stores/projectsApiMock')).api
}))

const outageError = new Error(
  `Error invoking remote method 'project:fetch-github-issues': Error: ${GITHUB_OUTAGE_MESSAGE} (HTTP 503). Try again in a while.`
)

const projectRecord = (path: string, githubUrl?: string, name = 'app'): ProjectRecord => ({
  path,
  name,
  status: 'active',
  priority: 'none',
  notes: '',
  source: 'first-party',
  githubUrl,
  hasGit: true,
  hasPackageJson: true,
  hasReadme: false,
  lastScannedAt: '2026-01-01T00:00:00.000Z'
})

describe('refreshPullRequest', () => {
  const PULL_REQUEST_URL = 'https://github.com/o/r/pull/9'
  const SEEDED_UPDATED_AT = '2026-01-01T00:00:00.000Z'

  const storeWithOpenPullRequest = () => {
    const store = useProjectsStore()
    const state = stateWithTicketIn('dev')
    Object.assign(getBoard(state, PROJECT_PATH).tickets[0], {
      pullRequestUrl: PULL_REQUEST_URL,
      pullRequestState: 'open',
      updatedAt: SEEDED_UPDATED_AT
    })
    const projects = [projectRecord(PROJECT_PATH, 'https://github.com/o/r')]
    store.state = { ...state, snapshot: { ...state.snapshot, projects } }
    return store
  }
  const savedTicket = (store: ReturnType<typeof useProjectsStore>) => getBoard(store.state, PROJECT_PATH).tickets[0]

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
  })

  it('saves a PR state change without stamping updatedAt', async () => {
    const mergedAt = '2026-01-05T00:00:00.000Z'
    api.fetchTicketPullRequest.mockResolvedValue({ url: PULL_REQUEST_URL, state: 'merged', mergedAt })
    const store = storeWithOpenPullRequest()

    await store.refreshPullRequest(PROJECT_PATH, savedTicket(store))

    expect(savedTicket(store)).toMatchObject({ pullRequestState: 'merged', pullRequestMergedAt: mergedAt })
    expect(savedTicket(store).updatedAt).toBe(SEEDED_UPDATED_AT)
    const sentPatch = api.updateTicket.mock.calls[0][1]
    expect(sentPatch).toMatchObject({ pullRequestState: 'merged', updatedAt: SEEDED_UPDATED_AT })
  })

  it('writes nothing when GitHub reports no change', async () => {
    api.fetchTicketPullRequest.mockResolvedValue({ url: PULL_REQUEST_URL, state: 'open', mergedAt: undefined })
    const store = storeWithOpenPullRequest()

    await store.refreshPullRequest(PROJECT_PATH, savedTicket(store))

    expect(api.updateTicket).not.toHaveBeenCalled()
  })

  it('drops the answer when the URL changed while GitHub was asked', async () => {
    const store = storeWithOpenPullRequest()
    const pastedUrl = 'https://github.com/o/r/pull/10'
    api.fetchTicketPullRequest.mockImplementation(async () => {
      savedTicket(store).pullRequestUrl = pastedUrl
      return { url: PULL_REQUEST_URL, state: 'merged', mergedAt: '2026-01-05T00:00:00.000Z' }
    })

    await store.refreshPullRequest(PROJECT_PATH, { ...savedTicket(store) })

    expect(savedTicket(store)).toMatchObject({ pullRequestUrl: pastedUrl, pullRequestState: 'open' })
    expect(api.updateTicket).not.toHaveBeenCalled()
  })

  describe('learning of a merge with no agent running (#372)', () => {
    const OTHER_PATH = '/code/other'
    const mergedAt = '2026-01-05T00:00:00Z'

    const storeWithPullRequestInPrd = (fullAuto: boolean) => {
      const store = storeWithOpenPullRequest()
      const board = getBoard(store.state, PROJECT_PATH)
      const lanes = board.lanes.map((lane) => (lane.id === 'prd' ? { ...lane, nextLaneId: 'dev' } : lane))
      const laneVisits = [{ laneId: 'prd', enteredAt: SEEDED_UPDATED_AT }]
      const tickets = board.tickets.map((ticket) => ({ ...ticket, laneId: 'prd', fullAuto, laneVisits }))
      store.state = { ...store.state, boards: { [PROJECT_PATH]: { ...board, lanes, tickets } } }
      return store
    }

    beforeEach(() => {
      mockEntityWrites()
      api.autoRunLane.mockImplementation(openedInProject)
      api.fetchTicketPullRequest.mockResolvedValue({ url: PULL_REQUEST_URL, state: 'merged', mergedAt })
    })

    it('marks a ticket without Full auto ready', async () => {
      const store = storeWithPullRequestInPrd(false)

      await store.refreshPullRequest(PROJECT_PATH, savedTicket(store))
      await flushLaunches()

      expect(savedTicket(store)).toMatchObject({ laneId: 'prd', readyLaneId: 'prd' })
      expect(api.updateTicket).toHaveBeenCalledWith('ticket-1', expect.objectContaining({ readyLaneId: 'prd' }))
      expect(api.autoRunLane).not.toHaveBeenCalled()
    })

    it("moves a full auto ticket and starts the next lane's agent once", async () => {
      const store = storeWithPullRequestInPrd(true)

      await store.refreshPullRequest(PROJECT_PATH, savedTicket(store))
      await store.refreshPullRequest(PROJECT_PATH, savedTicket(store))
      await flushLaunches()

      expect(savedTicket(store).laneId).toBe('dev')
      expect(api.updateTicket).toHaveBeenCalledWith('ticket-1', expect.objectContaining({ laneId: 'dev' }))
      expect(ticketLaunches()).toHaveLength(1)
    })

    it('leaves a merged ticket alone when the write is for another board', async () => {
      const store = storeWithPullRequestInPrd(true)
      Object.assign(savedTicket(store), { pullRequestState: 'merged', pullRequestMergedAt: mergedAt })
      const otherBoard = getBoard(stateWithTicketIn('idea'), PROJECT_PATH)
      const [otherTicket] = otherBoard.tickets
      const boards = { ...store.state.boards, [OTHER_PATH]: { ...otherBoard, tickets: [{ ...otherTicket, id: 'other-1' }] } }
      store.state = { ...store.state, boards }

      await store.updateTicket(OTHER_PATH, 'other-1', { title: 'Renamed' })
      await flushLaunches()

      expect(savedTicket(store).laneId).toBe('prd')
      expect(api.autoRunLane).not.toHaveBeenCalled()
    })
  })
})

const storeWithProjects = (...projects: ProjectRecord[]) => {
  const store = useProjectsStore()
  store.state = { ...createSeedState(), snapshot: { ...createSeedState().snapshot, projects } }
  return store
}

const storeWithProject = (path: string, githubUrl?: string, name = 'app') =>
  storeWithProjects(projectRecord(path, githubUrl, name))


describe('autoPullGithubIssues', () => {
  // The pulled-once set lives for the module's lifetime (one app launch), so
  // each test uses its own project path.
  const issue = { number: 3, title: 'Crash on save', body: '', htmlUrl: 'https://github.com/o/r/issues/3' }

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    api.saveProjectState.mockImplementation(async (state: Phase999State) => state)
    mockEntityWrites()
  })

  it('pulls once per project, however often the board is opened', async () => {
    api.fetchProjectGithubIssues.mockResolvedValue({ open: [issue], closed: [] })
    const store = storeWithProject('/code/pull-once', 'https://github.com/o/r')

    await Promise.all([store.autoPullGithubIssues('/code/pull-once'), store.autoPullGithubIssues('/code/pull-once')])
    await store.autoPullGithubIssues('/code/pull-once')

    expect(api.fetchProjectGithubIssues).toHaveBeenCalledTimes(1)
    const importedTitles = getBoard(store.state, '/code/pull-once').tickets.map((ticket) => ticket.title)
    expect(importedTitles).toEqual(['Crash on save'])
    expect(store.notice).toBe('Imported 1 issue into app.')
  })

  it('skips a project without a repo, with no error banner', async () => {
    const store = storeWithProject('/code/no-repo')

    await store.autoPullGithubIssues('/code/no-repo')

    expect(api.fetchProjectGithubIssues).not.toHaveBeenCalled()
    expect(store.error).toBeNull()
  })

  it('stays silent when nothing new arrived', async () => {
    api.fetchProjectGithubIssues.mockResolvedValue({ open: [], closed: [] })
    const store = storeWithProject('/code/nothing-new', 'https://github.com/o/r')

    await store.autoPullGithubIssues('/code/nothing-new')

    expect(store.notice).toBeNull()
    expect(api.createTicket).not.toHaveBeenCalled()
  })

  it('omits the closed-issue cutoff when nothing is imported yet', async () => {
    api.fetchProjectGithubIssues.mockResolvedValue({ open: [], closed: [] })
    const store = storeWithProject('/code/no-imports', 'https://github.com/o/r')

    await store.pullGithubIssues('/code/no-imports')

    expect(api.fetchProjectGithubIssues).toHaveBeenCalledWith('https://github.com/o/r', undefined)
  })

  it('moves and removes closed imports and reports both', async () => {
    const path = '/code/sync-closed'
    const store = storeWithProject(path, 'https://github.com/o/r')
    const imported = (issueNumber: number): Ticket => ({
      id: `t${issueNumber}`,
      number: issueNumber,
      laneId: 'github-issues',
      title: `Issue ${issueNumber}`,
      description: '',
      createdAt: '2026-03-01T00:00:00.000Z',
      externalId: `github:${issueNumber}`
    })
    const board = {
      lanes: [
        { id: 'github-issues', name: 'GitHub Issues', agentPrompt: '', agentFilePath: '' },
        { id: 'in-production', name: 'In Prod Env', agentPrompt: '', agentFilePath: '', closesTicket: true }
      ],
      tickets: [imported(1), imported(2)]
    }
    store.state = { ...store.state, boards: { [path]: board } }
    const closedIssue = (issueNumber: number, stateReason: string) => ({
      number: issueNumber,
      title: '',
      body: '',
      htmlUrl: '',
      stateReason
    })
    api.fetchProjectGithubIssues.mockResolvedValue({
      open: [],
      closed: [closedIssue(1, 'completed'), closedIssue(2, 'not_planned')]
    })

    await store.pullGithubIssues(path)

    expect(api.fetchProjectGithubIssues).toHaveBeenCalledWith('https://github.com/o/r', '2026-03-01T00:00:00.000Z')
    expect(api.updateTicket).toHaveBeenCalledWith('t1', expect.objectContaining({ laneId: 'in-production' }))
    expect(api.deleteTicket).toHaveBeenCalledWith('t2')
    const tickets = getBoard(store.state, path).tickets
    expect(tickets.map((ticket) => [ticket.id, ticket.laneId])).toEqual([['t1', 'in-production']])
    expect(store.notice).toBe('app: Moved 1 to In Prod Env, removed 1 closed.')
  })

  it('shows a failed pull as an error and does not retry it', async () => {
    api.fetchProjectGithubIssues.mockRejectedValue(new Error('GitHub rate limit exceeded'))
    const store = storeWithProject('/code/offline', 'https://github.com/o/r')

    await store.autoPullGithubIssues('/code/offline')
    await store.autoPullGithubIssues('/code/offline')

    expect(store.error).toBe('app: GitHub rate limit exceeded')
    expect(api.fetchProjectGithubIssues).toHaveBeenCalledTimes(1)
    expect(store.githubLoading['/code/offline']).toBe(false)
  })

  it('stays silent when GitHub is unreachable and pulls again on the next open', async () => {
    api.fetchProjectGithubIssues.mockRejectedValueOnce(offlineError).mockResolvedValueOnce({ open: [issue], closed: [] })
    const store = storeWithProject('/code/unreachable', 'https://github.com/o/r')

    await store.autoPullGithubIssues('/code/unreachable')
    expect(store.error).toBeNull()
    expect(store.githubLoading['/code/unreachable']).toBe(false)

    await store.autoPullGithubIssues('/code/unreachable')
    expect(api.fetchProjectGithubIssues).toHaveBeenCalledTimes(2)
    expect(store.notice).toBe('Imported 1 issue into app.')
  })

  it('stays silent during a GitHub outage and pulls again on the next open', async () => {
    api.fetchProjectGithubIssues.mockRejectedValueOnce(outageError).mockResolvedValueOnce({ open: [issue], closed: [] })
    const store = storeWithProject('/code/outage', 'https://github.com/o/r')

    await store.autoPullGithubIssues('/code/outage')
    expect(store.error).toBeNull()

    await store.autoPullGithubIssues('/code/outage')
    expect(api.fetchProjectGithubIssues).toHaveBeenCalledTimes(2)
    expect(store.notice).toBe('Imported 1 issue into app.')
  })

  it('shows a manual pull during a GitHub outage without the IPC wrapper', async () => {
    api.fetchProjectGithubIssues.mockRejectedValueOnce(outageError)
    const store = storeWithProject('/code/manual-outage', 'https://github.com/o/r')

    await store.pullGithubIssues('/code/manual-outage')

    expect(store.error).toBe('app: GitHub is having trouble right now (HTTP 503). Try again in a while.')
  })

  it('names the pulled project, not whichever board is open when the fetch resolves', async () => {
    let resolveFetch: (issues: { open: (typeof issue)[]; closed: [] }) => void = () => undefined
    api.fetchProjectGithubIssues
      .mockReturnValueOnce(new Promise((resolve) => (resolveFetch = resolve)))
      .mockResolvedValueOnce({ open: [], closed: [] })
    const store = storeWithProjects(
      projectRecord('/code/board-a', 'https://github.com/o/a', 'board-a'),
      projectRecord('/code/board-b', 'https://github.com/o/b', 'board-b')
    )

    const pullForA = store.autoPullGithubIssues('/code/board-a')
    // the user switches to board B while A's fetch is in flight
    await store.autoPullGithubIssues('/code/board-b')
    resolveFetch({ open: [issue], closed: [] })
    await pullForA

    expect(store.notice).toBe('Imported 1 issue into board-a.')
  })

  it('names the project when saving the pulled issues fails', async () => {
    api.fetchProjectGithubIssues.mockResolvedValue({ open: [issue], closed: [] })
    api.createLane.mockRejectedValue(new Error('disk full'))
    api.createTicket.mockRejectedValue(new Error('disk full'))
    const store = storeWithProject('/code/save-fails', 'https://github.com/o/r')

    await store.pullGithubIssues('/code/save-fails')

    expect(store.error).toBe('app: disk full')
    expect(store.notice).toBeNull()
  })

  it('names the project when a manual pull has no repo', async () => {
    const store = storeWithProject('/code/manual-no-repo')

    await store.pullGithubIssues('/code/manual-no-repo')

    expect(store.error).toBe('app has no linked GitHub repository.')
  })
})

describe('refreshBoardPullRequests', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
  })

  it.each([
    ['stops after the first request when GitHub is unreachable', offlineError, 1],
    ['stops after the first request during a GitHub outage', outageError, 1],
    ['stops after the first request at the rate limit', new Error('GitHub rate limit exceeded'), 1],
    ['skips only the ticket that failed otherwise', new Error('Not Found'), 3]
  ])('%s', async (_name, error, requestCount) => {
    const store = storeWithProject(PROJECT_PATH, 'https://github.com/o/r')
    const { boards } = stateWithTicketIn('dev')
    const board = getBoard({ ...store.state, boards }, PROJECT_PATH)
    const [template] = board.tickets
    board.tickets = [1, 2, 3].map((number) => ({ ...template, id: `ticket-${number}`, number, branchName: `t${number}` }))
    store.state = { ...store.state, boards }
    api.fetchTicketPullRequest.mockRejectedValueOnce(error)

    await store.refreshBoardPullRequests(PROJECT_PATH)

    expect(api.fetchTicketPullRequest).toHaveBeenCalledTimes(requestCount)
    expect(store.error).toBeNull()
  })

  it('shares a check that is still running instead of starting a second one (#372)', async () => {
    const store = storeWithProject(PROJECT_PATH, 'https://github.com/o/r')
    const { boards } = stateWithTicketIn('dev')
    getBoard({ ...store.state, boards }, PROJECT_PATH).tickets[0].branchName = 't7'
    store.state = { ...store.state, boards }
    api.fetchTicketPullRequest.mockResolvedValue(null)

    await Promise.all([store.refreshBoardPullRequests(PROJECT_PATH), store.refreshBoardPullRequests(PROJECT_PATH)])
    expect(api.fetchTicketPullRequest).toHaveBeenCalledTimes(1)

    await store.refreshBoardPullRequests(PROJECT_PATH)
    expect(api.fetchTicketPullRequest).toHaveBeenCalledTimes(2)
  })

  it('checks a merged ticket only while its merge time is missing (#372)', async () => {
    const store = storeWithProject(PROJECT_PATH, 'https://github.com/o/r')
    const { boards } = stateWithTicketIn('dev')
    const url = 'https://github.com/o/r/pull/7'
    const mergedAt = '2026-01-05T00:00:00Z'
    Object.assign(getBoard({ ...store.state, boards }, PROJECT_PATH).tickets[0], {
      pullRequestUrl: url,
      pullRequestState: 'merged'
    })
    store.state = { ...store.state, boards }
    mockEntityWrites()
    api.fetchTicketPullRequest.mockResolvedValue({ url, state: 'merged', mergedAt })

    await store.refreshBoardPullRequests(PROJECT_PATH)
    await store.refreshBoardPullRequests(PROJECT_PATH)

    expect(getBoard(store.state, PROJECT_PATH).tickets[0].pullRequestMergedAt).toBe(mergedAt)
    expect(api.fetchTicketPullRequest).toHaveBeenCalledTimes(1)
  })
})

describe('fetchGithub', () => {
  const github = { defaultBranch: 'main', openIssues: 2, stars: 5, forks: 1, fetchedAt: '2026-01-05T00:00:00.000Z' }

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    api.saveProjectState.mockImplementation(async (state: Phase999State) => state)
  })

  it('saves the GitHub data on its own project', async () => {
    api.fetchProjectGithub.mockResolvedValue(github)
    const store = storeWithProjects(projectRecord('/code/a', 'https://github.com/o/a', 'a'), projectRecord('/code/b', 'https://github.com/o/b', 'b'))

    await store.fetchGithub('/code/b')

    expect(api.fetchProjectGithub).toHaveBeenCalledExactlyOnceWith('https://github.com/o/b')
    expect(store.projects.map((project) => project.github)).toEqual([undefined, github])
    expect(store.notice).toBe('Updated GitHub data for b.')
    expect(store.githubLoading['/code/b']).toBe(false)
  })

  it('shows why the fetch failed and saves nothing', async () => {
    api.fetchProjectGithub.mockRejectedValue(new Error('GitHub rate limit exceeded'))
    const store = storeWithProject('/code/a', 'https://github.com/o/a')

    await store.fetchGithub('/code/a')

    expect(store.error).toBe('GitHub rate limit exceeded')
    expect(api.saveProjectState).not.toHaveBeenCalled()
    expect(store.githubLoading['/code/a']).toBe(false)
  })

  it('keeps its notice next to the error when every save fails (#350)', async () => {
    api.fetchProjectGithub.mockResolvedValue(github)
    const store = storeWithProject('/code/a', 'https://github.com/o/a')
    const { expectTriedThriceAndLoggedOnce } = failEverySave()

    await store.fetchGithub('/code/a')

    expect(store.notice).toMatch(/^Updated GitHub data for /)
    expectTriedThriceAndLoggedOnce()
  })
})
