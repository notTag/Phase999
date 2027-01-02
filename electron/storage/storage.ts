import type { Phase999State, Ticket, TicketWritePatch } from '../../src/shared/projectTypes.js'
import type { CopyLanePrompts, StateRepository } from './stateRepository.js'

const ASYNC_METHODS = [
  'getState',
  'scanDirectories',
  'peekState',
  'saveState',
  'createTicket',
  'updateTicket',
  'settleTicketWait',
  'claimStartRequest',
  'saveStartRefusal',
  'moveReleasedTickets',
  'deleteTicket',
  'listTrash',
  'restoreTicket',
  'deleteTrashedTickets',
  'listQuestions',
  'answerQuestion',
  'reopenQuestion',
  'createSwimLane',
  'updateSwimLane',
  'updateWorkflowLane',
  'isActiveWorkflowLocked',
  'reorderSwimLanes',
  'deleteSwimLane',
  'activateWorkflow',
  'ensureWorkflow',
  'createEmptyWorkflow',
  'cloneWorkflow',
  'setGlobalRules',
  'setStandingAnswers',
  'setVariables',
  'setLeadOrchestratorPrompt',
  'updateLeadOrchestratorSettings',
  'setDefaultWorkflow',
  'setWorkflowLocked',
  'deleteWorkflow',
  'renameWorkflow',
  'workflowSummaries',
  'inactiveWorkflowLanes',
  'listLaneStore',
  'publishLane',
  'deleteLaneStoreEntry',
  'addLaneFromStore',
  'laneStoreHistory',
  'restoreLaneStoreVersion',
  'boardsWithLaneUpdates',
  'outdatedLinkedLaneIds',
  'pullLaneUpdate',
  'forceLaneUpdate',
  'listWorkflowStore',
  'publishWorkflow',
  'listWorkflowStoreHistory',
  'restoreWorkflowStoreVersion',
  'deleteWorkflowStoreEntry',
  'addWorkflowFromStore',
  'boardsWithWorkflowUpdates',
  'outdatedLinkedWorkflowIds',
  'outdatedLockedWorkflowIds',
  'pullWorkflowUpdate',
  'cloneLockedWorkflow',
  'forceWorkflowUpdate',
  'lane',
  'lanesOf',
  'updateProject',
  'setSetting',
  'readSetting',
  'closedTicketMetrics',
  'completedWorkOf'
] as const satisfies (keyof StateRepository)[]

type AsyncMethod = Exclude<(typeof ASYNC_METHODS)[number], 'updateTicket' | 'cloneWorkflow'>

type Asynchronous<Method> = Method extends (...args: infer Args) => infer Result ? (...args: Args) => Promise<Result> : never

export type StateStorage = { [Name in AsyncMethod]: Asynchronous<StateRepository[Name]> } & {
  updateTicket: (id: string, patch: TicketWritePatch) => Promise<Ticket>
  cloneWorkflow: (projectPath: string, name: string, copyPrompts?: CopyLanePrompts, whenSaved?: () => void) => Promise<Phase999State>
  settled: () => Promise<void>
} & Pick<StateRepository, 'close' | 'dropBaseline' | 'hasBaseline' | 'hasExternalChanges'>

export const sqliteStorage = (repository: StateRepository): StateStorage => {
  const asyncMethods = ASYNC_METHODS.map((name) => {
    const method = repository[name] as (...args: unknown[]) => unknown
    return [name, async (...args: unknown[]) => method.apply(repository, args)]
  })
  return {
    ...Object.fromEntries(asyncMethods),
    close: () => repository.close(),
    dropBaseline: () => repository.dropBaseline(),
    settled: async () => undefined,
    get hasBaseline() {
      return repository.hasBaseline
    },
    hasExternalChanges: () => repository.hasExternalChanges()
  }
}
