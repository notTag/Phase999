import { randomUUID } from 'node:crypto'

import {
  createSeedState,
  CURRENT_ORCHESTRATOR_DEFAULT_PROMPT,
  UNASSIGNED_LANE_ID,
  withoutStoreOwnedFields,
  type LaneStoreEntry,
  type LaneStoreVersion,
  type LaneWritePatch,
  type LaneMarkdownKind,
  type BoardVariable,
  type LeadOrchestratorSettings,
  type MetricWindows,
  type Phase999State,
  type ProjectRecord,
  type ProjectWritePatch,
  type RestoredTicket,
  type TrashedTicket,
  type PublishMode,
  type Question,
  type QuestionChange,
  type StartRefusal,
  type SwimLane,
  type Ticket,
  type TicketWritePatch,
  type WorkflowStoreEntry,
  type WorkflowStoreVersion,
  type WorkflowSummary
} from '../../src/shared/projectTypes.js'
import { clonedLaneIds } from '../../src/shared/laneIds.js'
import { ApiClient, ApiError, type ApiClientOptions, type ApiConnection } from './apiClient.js'
import { ApiEvents } from './apiEvents.js'
import { SETTING_VERSION } from './schema.js'
import {
  stateChangesOf,
  withLaneOrder,
  withoutLane,
  withoutTicket,
  withStoredLane,
  withStoredProject,
  withStoredTicket,
  type PositionedLane
} from './stateChanges.js'
import type {
  ClosedTicketMetrics,
  CompletedWork,
  CopiedPromptPaths,
  CopyLanePrompts,
  PromptsByLaneId,
  WorkflowPromptFiles
} from './stateRepository.js'
import type { StateStorage } from './storage.js'

interface PreparedPrompts {
  revision: string
  workflowName: string
  lanes: SwimLane[]
  prompts: PromptsByLaneId
  replacedLanes: SwimLane[]
}

interface FullWorkflow extends Omit<WorkflowSummary, 'lanes'> {
  lanes: SwimLane[]
  active?: boolean
}

interface WaitingSave {
  heldState?: Phase999State
}

type PromptReader = Pick<WorkflowPromptFiles, 'read'>
type UpdatesByProject = Record<string, string[]>

export interface ApiStorageOptions extends Pick<ApiClientOptions, 'timeoutMs'> {
  onExternalChange?: () => void
}

const pathOf = (...segments: string[]) => `/v1/${segments.map(encodeURIComponent).join('/')}`

const clearedAsNull = (patch: object) =>
  Object.fromEntries(Object.entries(patch).map(([name, value]) => [name, value ?? null]))

const isMissing = (error: unknown) => error instanceof ApiError && error.status === 404

const isGuardMiss = (error: unknown) => error instanceof ApiError && error.status === 409

const ROUTE_MISSING_STATUSES = [404, 405]

const isUnknownRoute = (error: unknown) =>
  error instanceof ApiError && error.status !== undefined && ROUTE_MISSING_STATUSES.includes(error.status)

const mayHaveSaved = (error: unknown) => error instanceof ApiError && error.mayHaveSaved

export class ApiStorage implements StateStorage {
  private readonly client: ApiClient
  private readonly events: ApiEvents
  private readonly onExternalChange: () => void
  private baseline: Phase999State | undefined
  private readonly waitingSaves = new Set<WaitingSave>()
  private hasUnreadChanges = true
  private currentPage = 0
  private runningTaskPage = 0
  private lastWrite: Promise<unknown> = Promise.resolve()

  constructor(connection: ApiConnection, { onExternalChange = () => undefined, timeoutMs }: ApiStorageOptions = {}) {
    this.client = new ApiClient(connection, { clientId: randomUUID(), timeoutMs })
    this.onExternalChange = onExternalChange
    this.events = new ApiEvents(this.client, {
      onConnected: () => this.markChanged(),
      onChange: (clientId) => {
        if (clientId !== this.client.clientId) this.markChanged()
      }
    })
  }

  get hasBaseline() {
    return this.baseline !== undefined
  }

  dropBaseline() {
    this.leaveHeldStateToWaitingSaves()
    this.baseline = undefined
    this.currentPage += 1
  }

  hasExternalChanges() {
    return this.events.isConnected && this.hasUnreadChanges
  }

  close() {
    this.events.close()
  }

  async settled() {
    await this.earlierWrites()
  }

  getState() {
    return this.oneAtATime(() => this.loadState())
  }

  async scanDirectories() {
    const { scanDirectories } = await this.read<Pick<Phase999State, 'scanDirectories'>>('/v1/state', {
      fields: 'scanDirectories'
    })
    return scanDirectories
  }

  async peekState() {
    await this.earlierWrites()
    return this.fetchState()
  }

  saveState(state: Phase999State) {
    const waitingSave: WaitingSave = {}
    this.waitingSaves.add(waitingSave)
    return this.write(() => {
      this.waitingSaves.delete(waitingSave)
      return this.sendState(state, waitingSave.heldState ?? this.baseline)
    })
  }

  createTicket(projectPath: string, ticket: Omit<Ticket, 'number'>) {
    return this.write(async () => {
      const { number: _number, ...fields } = withoutStoreOwnedFields(ticket as Ticket)
      const created = await this.client.send<Ticket>('POST', '/v1/tickets', { body: { ...fields, project: projectPath } })
      this.patchBaseline((baseline) => withStoredTicket(baseline, projectPath, created))
      return created
    })
  }

  updateTicket(id: string, patch: TicketWritePatch) {
    return this.write(() => this.patchTicket(id, clearedAsNull(patch)))
  }

  settleTicketWait(id: string, awaited: number[], remaining: number[]) {
    const clearedWait = { waitsFor: null, holdLaneId: null }
    const settledWait = remaining.length > 0 ? { waitsFor: remaining } : clearedWait
    return this.patchTicketIfExpected(id, { ...settledWait, fromWaitsFor: awaited })
  }

  claimStartRequest(id: string, requestId: string) {
    return this.patchTicketIfExpected(id, { startRequest: null, startRefusal: null, fromStartRequest: requestId })
  }

  saveStartRefusal(id: string, startRefusal: StartRefusal) {
    return this.patchTicketIfExpected(id, { startRefusal, fromStartRequest: null })
  }

  private patchTicketIfExpected(id: string, guardedBody: object) {
    return this.write(async () => {
      try {
        return await this.patchTicket(id, guardedBody)
      } catch (error) {
        if (isGuardMiss(error) || isMissing(error)) return null
        throw error
      }
    })
  }

  private async patchTicket(id: string, body: object) {
    const updated = await this.client.send<Ticket>('PATCH', pathOf('tickets', id), { body })
    this.patchBaseline((baseline) => {
      const boards = Object.entries(baseline.boards ?? {})
      const owner = boards.find(([, board]) => board.tickets.some((ticket) => ticket.id === id))
      return owner ? withStoredTicket(baseline, owner[0], updated) : baseline
    })
    return updated
  }

  moveReleasedTickets(projectPath: string, ticketIds: string[], version: string) {
    return this.write(async () => {
      const body = { project: projectPath, ticketIds, version }
      const releasedTickets = await this.client.send<Ticket[]>('POST', '/v1/releases', { body })
      for (const ticket of releasedTickets) this.patchBaseline((baseline) => withStoredTicket(baseline, projectPath, ticket))
    })
  }

  deleteTicket(id: string) {
    return this.write(async () => {
      await this.client.send('DELETE', pathOf('tickets', id)).catch((error: unknown) => {
        if (!isMissing(error)) throw error
      })
      this.patchBaseline((baseline) => withoutTicket(baseline, id))
    })
  }

  listTrash(projectPath: string) {
    return this.read<TrashedTicket[]>('/v1/trash', { project: projectPath })
  }

  restoreTicket(projectPath: string, id: string) {
    return this.write(async () => {
      const restorePath = pathOf('trash', id, 'restore')
      const restoring = this.client.send<RestoredTicket>('POST', restorePath, { body: { project: projectPath } })
      return restoring.catch((error: unknown) => {
        if (isMissing(error)) return null
        throw error
      })
    })
  }

  deleteTrashedTickets(ids: string[]) {
    return this.write(async () => {
      const deleteForever = () => this.client.send<{ deletedIds: string[] }>('POST', '/v1/trash/delete', { body: { ids } })
      try {
        const { deletedIds } = await deleteForever()
        return deletedIds
      } catch (error) {
        if (!mayHaveSaved(error)) throw error
        await deleteForever()
        return this.idsWithoutTicket(ids)
      }
    })
  }

  private async idsWithoutTicket(ids: string[]) {
    const tickets = await Promise.all(ids.map((id) => this.client.getOrUndefined<Ticket>(pathOf('tickets', id))))
    return ids.filter((_id, index) => tickets[index] === undefined)
  }

  async listQuestions(projectPath: string) {
    await this.earlierWrites()
    return this.read<Question[]>('/v1/questions', { project: projectPath })
  }

  answerQuestion(id: string, answer: string) {
    return this.changeQuestion(id, 'answer', { answer })
  }

  reopenQuestion(id: string) {
    return this.changeQuestion(id, 'reopen')
  }

  private changeQuestion(id: string, action: string, body?: object) {
    return this.write(async () => {
      try {
        return await this.client.send<QuestionChange>('POST', pathOf('questions', id, action), { body })
      } catch (error) {
        if (isMissing(error)) return null
        throw error
      }
    })
  }

  createSwimLane(projectPath: string, lane: SwimLane) {
    return this.writeLane(projectPath, 'POST', '/v1/lanes', lane)
  }

  updateSwimLane(projectPath: string, laneId: string, patch: LaneWritePatch) {
    return this.writeLane(projectPath, 'PATCH', pathOf('lanes', laneId), clearedAsNull(patch))
  }

  updateWorkflowLane(projectPath: string, workflowId: string, laneId: string, patch: LaneWritePatch) {
    return this.write(async () => {
      const lane = await this.client.send<SwimLane | undefined>('PATCH', pathOf('workflows', workflowId, 'lanes', laneId), {
        body: { ...clearedAsNull(patch), project: projectPath }
      })
      if (!lane) return null
      return this.keepLane(projectPath, lane)
    })
  }

  async isActiveWorkflowLocked(projectPath: string) {
    const workflows = await this.workflows(projectPath)
    return workflows.some((workflow) => workflow.active && workflow.locked)
  }

  reorderSwimLanes(projectPath: string, laneIds: string[]) {
    return this.write(async () => {
      await this.client.send('PUT', '/v1/lanes/order', { body: { project: projectPath, laneIds } })
      this.patchBaseline((baseline) => withLaneOrder(baseline, projectPath, laneIds))
    })
  }

  deleteSwimLane(projectPath: string, laneId: string) {
    return this.write(async () => {
      await this.client.send('DELETE', pathOf('lanes', laneId), { query: { project: projectPath } })
      this.patchBaseline((baseline) => withoutLane(baseline, projectPath, laneId))
    })
  }

  activateWorkflow(projectPath: string, workflowId: string) {
    return this.change('POST', pathOf('workflows', workflowId, 'activate'), { project: projectPath })
  }

  ensureWorkflow(projectPath: string) {
    return this.change('POST', '/v1/workflows', { project: projectPath, mode: 'default' })
  }

  createEmptyWorkflow(projectPath: string, name: string) {
    return this.change('POST', '/v1/workflows', { project: projectPath, mode: 'empty', name })
  }

  cloneWorkflow(projectPath: string, name: string, copyPrompts?: CopyLanePrompts, whenSaved?: () => void) {
    return this.write(async () => {
      const lanes = await this.fetchLanes(projectPath)
      const clonedIds = clonedLaneIds(lanes.map(({ lane }) => lane.id))
      const copiedPaths = copyPrompts?.(lanes.map(({ lane }) => lane), name.trim(), clonedIds) ?? {}
      const promptPaths = Object.fromEntries(lanes.map(({ lane }) => [lane.id, copiedPaths[lane.id] ?? null]))
      try {
        const body = { project: projectPath, mode: 'clone', name, promptPaths, laneIds: Object.fromEntries(clonedIds) }
        await this.client.send('POST', '/v1/workflows', { body })
      } catch (error) {
        if (mayHaveSaved(error) && (await this.usesAnyPrompt(projectPath, Object.values(copiedPaths)))) whenSaved?.()
        throw error
      }
      whenSaved?.()
      return this.loadState()
    })
  }

  setGlobalRules(projectPath: string, kind: LaneMarkdownKind, rules: string[]) {
    const field = kind === 'agent' ? 'globalAgentRules' : 'globalOrchestratorRules'
    return this.changeProject(projectPath, { [field]: rules })
  }

  setStandingAnswers(projectPath: string, standingAnswers: string[]) {
    return this.changeProject(projectPath, { standingAnswers })
  }

  setVariables(projectPath: string, variables: BoardVariable[]) {
    return this.changeProject(projectPath, { variables })
  }

  setLeadOrchestratorPrompt(projectPath: string, leadOrchestratorPrompt: string) {
    return this.changeProject(projectPath, { leadOrchestratorPrompt })
  }

  updateLeadOrchestratorSettings(projectPath: string, patch: LeadOrchestratorSettings) {
    const isEmpty = Object.values(patch).every((value) => value === undefined)
    return isEmpty ? this.getState() : this.changeProject(projectPath, { leadOrchestratorSettings: patch })
  }

  setDefaultWorkflow(projectPath: string, defaultWorkflowId: string | null) {
    return this.changeProject(projectPath, { defaultWorkflowId })
  }

  setWorkflowLocked(projectPath: string, workflowId: string, locked: boolean) {
    return this.change('PATCH', pathOf('workflows', workflowId), { project: projectPath, locked })
  }

  deleteWorkflow(projectPath: string, workflowId: string) {
    return this.remove(pathOf('workflows', workflowId), { project: projectPath })
  }

  renameWorkflow(projectPath: string, workflowId: string, name: string) {
    return this.change('PATCH', pathOf('workflows', workflowId), { project: projectPath, name })
  }

  async workflowSummaries(projectPath: string): Promise<WorkflowSummary[]> {
    const workflows = await this.workflows(projectPath)
    return workflows.map(({ active: _active, ...summary }) => summary)
  }

  async inactiveWorkflowLanes(projectPath: string) {
    const workflows = await this.workflows(projectPath, { lanes: 'full' })
    const inactiveWorkflows = workflows.filter((workflow) => !workflow.active)
    return inactiveWorkflows.map(({ name, lanes }) => ({ name, lanes }))
  }

  listLaneStore() {
    return this.read<LaneStoreEntry[]>('/v1/lane-store')
  }

  publishLane(projectPath: string, laneId: string, promptFiles: PromptReader) {
    return this.write(async () => {
      const prompts = await this.lanePrompts(projectPath, laneId, promptFiles)
      await this.client.send('POST', '/v1/lane-store', { body: { project: projectPath, laneId, prompts } })
      return this.loadState()
    })
  }

  deleteLaneStoreEntry(entryId: string) {
    return this.remove(pathOf('lane-store', entryId))
  }

  addLaneFromStore(projectPath: string, entryId: string, promptFiles: WorkflowPromptFiles, versionId?: string) {
    return this.changeWithPrompts(pathOf('lane-store', entryId, 'add'), { project: projectPath, versionId }, promptFiles)
  }

  laneStoreHistory(entryId: string) {
    return this.read<LaneStoreVersion[]>(pathOf('lane-store', entryId, 'versions'))
  }

  restoreLaneStoreVersion(projectPath: string, entryId: string, versionId: string) {
    return this.write(async () => {
      const restorePath = pathOf('lane-store', entryId, 'versions', versionId, 'restore')
      await this.client.send('POST', restorePath, { body: { project: projectPath } })
    })
  }

  async boardsWithLaneUpdates() {
    return Object.keys(await this.read<UpdatesByProject>('/v1/lane-store/updates'))
  }

  async outdatedLinkedLaneIds(projectPath: string) {
    const updates = await this.read<UpdatesByProject>('/v1/lane-store/updates')
    return updates[projectPath] ?? []
  }

  pullLaneUpdate(projectPath: string, laneId: string, promptFiles: WorkflowPromptFiles) {
    return this.write(async () => {
      const currentPrompts = await this.lanePrompts(projectPath, laneId, promptFiles)
      const body = { project: projectPath, currentPrompts }
      await this.writePrompts(pathOf('lanes', laneId, 'store-update'), body, promptFiles)
    })
  }

  forceLaneUpdate(projectPath: string, laneId: string, promptFiles: WorkflowPromptFiles) {
    return this.changeWithPrompts(pathOf('lanes', laneId, 'store-update'), { project: projectPath, force: true }, promptFiles)
  }

  listWorkflowStore() {
    return this.read<WorkflowStoreEntry[]>('/v1/workflow-store')
  }

  publishWorkflow(projectPath: string, workflowId: string, promptFiles: PromptReader, mode: PublishMode = 'overwrite') {
    return this.write(async () => {
      const prompts = await this.workflowPrompts(projectPath, workflowId, promptFiles)
      await this.client.send('POST', '/v1/workflow-store', { body: { project: projectPath, workflowId, mode, prompts } })
      return this.loadState()
    })
  }

  listWorkflowStoreHistory(entryId: string) {
    return this.read<WorkflowStoreVersion[]>(pathOf('workflow-store', entryId, 'versions'))
  }

  restoreWorkflowStoreVersion(projectPath: string, workflowId: string, versionId: string, promptFiles: WorkflowPromptFiles) {
    return this.write(async () => {
      const currentPrompts = await this.workflowPrompts(projectPath, workflowId, promptFiles)
      const body = { project: projectPath, versionId, currentPrompts }
      await this.writePrompts(pathOf('workflows', workflowId, 'store-restore'), body, promptFiles)
      return this.loadState()
    })
  }

  deleteWorkflowStoreEntry(entryId: string) {
    return this.remove(pathOf('workflow-store', entryId))
  }

  addWorkflowFromStore(projectPath: string, entryId: string, promptFiles: WorkflowPromptFiles, versionId?: string) {
    return this.changeWithPrompts(pathOf('workflow-store', entryId, 'add'), { project: projectPath, versionId }, promptFiles)
  }

  async boardsWithWorkflowUpdates() {
    const updates = await this.read<UpdatesByProject>('/v1/workflow-store/updates')
    const lockedUpdates = await this.lockedWorkflowUpdates()
    return Object.keys({ ...updates, ...lockedUpdates })
  }

  async outdatedLinkedWorkflowIds(projectPath: string) {
    const updates = await this.read<UpdatesByProject>('/v1/workflow-store/updates')
    return updates[projectPath] ?? []
  }

  async outdatedLockedWorkflowIds(projectPath: string) {
    const lockedUpdates = await this.lockedWorkflowUpdates()
    return lockedUpdates[projectPath] ?? []
  }

  cloneLockedWorkflow(projectPath: string, workflowId: string, promptFiles: WorkflowPromptFiles) {
    return this.write(() => this.writePrompts(pathOf('workflows', workflowId, 'store-clone'), { project: projectPath }, promptFiles))
  }

  pullWorkflowUpdate(projectPath: string, workflowId: string, promptFiles: WorkflowPromptFiles) {
    const updatePath = pathOf('workflows', workflowId, 'store-update')
    return this.write(async () => {
      const updates = await this.client.get<UpdatesByProject>('/v1/workflow-store/updates')
      const isStillBehind = updates[projectPath]?.includes(workflowId)
      if (isStillBehind) await this.writePrompts(updatePath, { project: projectPath, force: true }, promptFiles)
    })
  }

  forceWorkflowUpdate(projectPath: string, workflowId: string, promptFiles: WorkflowPromptFiles) {
    const updatePath = pathOf('workflows', workflowId, 'store-update')
    return this.changeWithPrompts(updatePath, { project: projectPath, force: true }, promptFiles)
  }

  async lane(projectPath: string, laneId: string): Promise<SwimLane | undefined> {
    const lanes = await this.lanesOf(projectPath)
    return lanes.find(({ lane }) => lane.id === laneId)?.lane
  }

  async lanesOf(projectPath: string) {
    await this.earlierWrites()
    return this.fetchLanes(projectPath)
  }

  updateProject(projectPath: string, patch: ProjectWritePatch) {
    return this.write(async () => {
      const { notes, priority, status } = patch
      const isEmpty = [notes, priority, status].every((value) => value === undefined)
      const updated = isEmpty
        ? await this.fetchProject(projectPath)
        : await this.client.send<ProjectRecord>('PATCH', '/v1/projects', { body: { project: projectPath, notes, priority, status } })
      this.patchBaseline((baseline) => withStoredProject(baseline, updated))
      return updated
    })
  }

  setSetting(key: string, value: string) {
    return this.write(async () => {
      await this.client.send('PUT', pathOf('settings', key), { body: { value } })
    })
  }

  async readSetting(key: string) {
    await this.earlierWrites()
    return this.fetchSetting(key)
  }

  async closedTicketMetrics(projectPaths: string[], { today, week, month, year }: MetricWindows) {
    if (projectPaths.length === 0) return []
    return this.read<ClosedTicketMetrics[]>('/v1/metrics/closed', { project: projectPaths, today, week, month, year })
  }

  async completedWorkOf(projectPath: string) {
    await this.earlierWrites()
    return this.client.getOrUndefined<CompletedWork>('/v1/metrics/completed', { project: projectPath })
  }

  private oneAtATime<Result>(task: () => Promise<Result>): Promise<Result> {
    const page = this.currentPage
    const result = this.lastWrite.then(() => {
      this.runningTaskPage = page
      return task()
    })
    this.lastWrite = result.catch(() => undefined)
    return result
  }

  private write<Result>(task: () => Promise<Result>): Promise<Result> {
    return this.oneAtATime(async () => {
      try {
        return await task()
      } catch (error) {
        this.markChanged()
        throw error
      }
    })
  }

  private async earlierWrites() {
    await this.lastWrite
  }

  private async read<Answer>(apiPath: string, query?: Record<string, string | string[]>) {
    await this.earlierWrites()
    return this.client.get<Answer>(apiPath, query)
  }

  private async lockedWorkflowUpdates(): Promise<UpdatesByProject> {
    try {
      return await this.read<UpdatesByProject>('/v1/workflow-store/locked-updates')
    } catch (error) {
      if (isUnknownRoute(error)) return {}
      throw error
    }
  }

  private markChanged() {
    const isNews = !this.hasUnreadChanges
    this.hasUnreadChanges = true
    if (isNews) this.onExternalChange()
  }

  private leaveHeldStateToWaitingSaves() {
    for (const waitingSave of this.waitingSaves) waitingSave.heldState ??= this.baseline
  }

  private patchBaseline(patch: (baseline: Phase999State) => Phase999State) {
    if (this.baseline) this.baseline = patch(this.baseline)
    for (const waitingSave of this.waitingSaves) {
      if (waitingSave.heldState) waitingSave.heldState = patch(waitingSave.heldState)
    }
  }

  private async loadState(): Promise<Phase999State> {
    await this.events.firstAttempt
    this.hasUnreadChanges = false
    try {
      const state = await this.fetchState()
      const isEmpty = state.snapshot.projects.length === 0 && (await this.fetchSetting(SETTING_VERSION)) === undefined
      if (isEmpty) return await this.sendState(createSeedState(), this.baseline)
      this.leaveHeldStateToWaitingSaves()
      if (this.runningTaskPage === this.currentPage) this.baseline = structuredClone(state)
      return state
    } catch (error) {
      this.hasUnreadChanges = true
      throw error
    }
  }

  private async sendState(state: Phase999State, heldState: Phase999State | undefined) {
    const stamped = { ...state, updatedAt: new Date().toISOString() }
    await this.client.send('POST', '/v1/state/changes', { body: stateChangesOf(stamped, heldState) })
    for (const waitingSave of this.waitingSaves) waitingSave.heldState = stamped
    return this.loadState()
  }

  private async fetchState(): Promise<Phase999State> {
    const state = await this.client.get<Phase999State>('/v1/state')
    const storedPrompt = state.defaultAgentOrchestratorPrompt
    const defaultAgentOrchestratorPrompt = storedPrompt?.trim() ? storedPrompt : CURRENT_ORCHESTRATOR_DEFAULT_PROMPT
    return { ...state, defaultAgentOrchestratorPrompt }
  }

  private async fetchSetting(key: string) {
    const setting = await this.client.getOrUndefined<{ value: string }>(pathOf('settings', key))
    return setting?.value
  }

  private async fetchProject(projectPath: string) {
    const projects = await this.client.get<ProjectRecord[]>('/v1/projects', { path: projectPath })
    const project = projects.find((candidate) => candidate.path === projectPath)
    if (!project) throw new Error(`Project ${projectPath} does not exist.`)
    return project
  }

  private async fetchLanes(projectPath: string): Promise<PositionedLane[]> {
    type LaneAnswer = SwimLane & { position: number }
    const lanes = (await this.client.getOrUndefined<LaneAnswer[]>('/v1/lanes', { project: projectPath })) ?? []
    return lanes.map(({ position, ...lane }) => ({ lane, position }))
  }

  private async workflows(projectPath: string, query: { lanes?: 'full' } = {}): Promise<FullWorkflow[]> {
    await this.earlierWrites()
    return this.fetchWorkflows(projectPath, query)
  }

  private async fetchWorkflows(projectPath: string, query: { lanes?: 'full' }) {
    const workflows = await this.client.getOrUndefined<FullWorkflow[]>('/v1/workflows', { project: projectPath, ...query })
    return workflows ?? []
  }

  private async lanePrompts(projectPath: string, laneId: string, promptFiles: PromptReader) {
    if (laneId === UNASSIGNED_LANE_ID) return {}
    const lanes = await this.fetchLanes(projectPath)
    const namedLane = lanes.find(({ lane }) => lane.id === laneId)
    return namedLane ? promptFiles.read([namedLane.lane]) : {}
  }

  private async workflowPrompts(projectPath: string, workflowId: string, promptFiles: PromptReader) {
    const findWorkflow = async () => {
      const workflows = await this.fetchWorkflows(projectPath, { lanes: 'full' })
      return workflows.find((candidate) => candidate.id === workflowId)
    }
    const saveActiveWorkflow = () =>
      this.client.send('POST', '/v1/workflows', { body: { project: projectPath, mode: 'default' } })
    let workflow = await findWorkflow()
    if (!workflow) {
      await saveActiveWorkflow()
      workflow = await findWorkflow()
    }
    return promptFiles.read(workflow?.lanes ?? [])
  }

  private async writePrompts(apiPath: string, body: object, promptFiles: WorkflowPromptFiles) {
    const prepared = await this.client.send<PreparedPrompts | { skipped: string }>('POST', apiPath, { body })
    if ('skipped' in prepared) return
    const { revision, workflowName, lanes, prompts, replacedLanes } = prepared
    const paths: Record<string, CopiedPromptPaths> = promptFiles.write(lanes, prompts, replacedLanes, workflowName)
    const writtenLanes = lanes.map((lane) => ({ ...lane, ...paths[lane.id] }))
    const written = promptFiles.read(writtenLanes)
    try {
      await this.client.send('POST', apiPath, { body: { ...body, revision, written, paths } })
    } catch (error) {
      if (mayHaveSaved(error) && (await this.hasMovedPast(revision, apiPath, body))) promptFiles.keepWritten?.()
      throw error
    }
    promptFiles.keepWritten?.()
  }

  private async hasMovedPast(revision: string, apiPath: string, body: object) {
    try {
      const prepared = await this.client.send<PreparedPrompts | { skipped: string }>('POST', apiPath, { body })
      return 'skipped' in prepared || prepared.revision !== revision
    } catch (error) {
      return !mayHaveSaved(error) && error instanceof ApiError && error.status !== undefined
    }
  }

  private async usesAnyPrompt(projectPath: string, promptPaths: CopiedPromptPaths[]) {
    const agentFilePaths = new Set(promptPaths.map(({ agentFilePath }) => agentFilePath))
    try {
      const workflows = await this.fetchWorkflows(projectPath, { lanes: 'full' })
      return workflows.some(({ lanes }) => lanes.some((lane) => agentFilePaths.has(lane.agentFilePath)))
    } catch {
      return false
    }
  }

  private changeWithPrompts(apiPath: string, body: object, promptFiles: WorkflowPromptFiles) {
    return this.write(async () => {
      await this.writePrompts(apiPath, body, promptFiles)
      return this.loadState()
    })
  }

  private change(method: string, apiPath: string, body: object) {
    return this.write(async () => {
      await this.client.send(method, apiPath, { body })
      return this.loadState()
    })
  }

  private changeProject(projectPath: string, fields: object) {
    return this.change('PATCH', '/v1/projects', { ...fields, project: projectPath })
  }

  private remove(apiPath: string, query?: Record<string, string>) {
    return this.write(async () => {
      await this.client.send('DELETE', apiPath, { query })
      return this.loadState()
    })
  }

  private writeLane(projectPath: string, method: string, apiPath: string, fields: object) {
    return this.write(async () => {
      const lane = await this.client.send<SwimLane>(method, apiPath, { body: { ...fields, project: projectPath } })
      return this.keepLane(projectPath, lane)
    })
  }

  private keepLane(projectPath: string, answer: SwimLane) {
    const { position: _position, ...lane } = answer as SwimLane & { position?: number }
    this.patchBaseline((baseline) => withStoredLane(baseline, projectPath, lane))
    return lane
  }
}
