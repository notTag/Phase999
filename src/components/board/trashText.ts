import {
  boardLaneById,
  boardWorkflows,
  isFullAuto,
  laneMayHaveAgentWork,
  plural,
  UNASSIGNED_LANE_NAME,
  type ProjectBoard,
  type RestoredTicket,
  type TrashedTicket
} from '@/shared/projectTypes'

const hiddenLanePlace = (board: ProjectBoard, laneId: string) => {
  const workflow = boardWorkflows(board).find(({ lanes }) => lanes.some(({ id }) => id === laneId))
  const lane = workflow?.lanes.find(({ id }) => id === laneId)
  return workflow && lane ? { laneName: lane.name, workflowName: workflow.name } : undefined
}

export const restoredText = ({ ticket, goneLaneName, previousNumber }: RestoredTicket, board: ProjectBoard): string => {
  const lane = boardLaneById(board, ticket.laneId)
  const hiddenPlace = lane ? undefined : hiddenLanePlace(board, ticket.laneId)
  const laneName = lane?.name ?? hiddenPlace?.laneName ?? UNASSIGNED_LANE_NAME
  const numbers = previousNumber === undefined ? `#${ticket.number}` : `#${previousNumber} as #${ticket.number}`
  const isAgentRunning = ticket.agentRun?.status === 'running'
  const fullAutoWouldStart =
    lane !== undefined && !lane.closesTicket && !isAgentRunning && isFullAuto(ticket, lane) && laneMayHaveAgentWork(lane)
  const sentences = [
    `Restored ${numbers} to ${laneName}.`,
    previousNumber !== undefined && `The number #${previousNumber} was taken.`,
    goneLaneName !== undefined && `Its lane, ${goneLaneName}, is gone.`,
    hiddenPlace && `That lane is in the ${hiddenPlace.workflowName} workflow: switch to it to see the ticket.`,
    fullAutoWouldStart && "Its agent doesn't start by itself: use Run."
  ]
  return sentences.filter(Boolean).join(' ')
}

export const goneFromTrashText = ({ number }: TrashedTicket, isReloaded: boolean): string => {
  const gone = `#${number} is no longer in the trash.`
  return isReloaded ? `${gone} The list was reloaded.` : gone
}

export const ALL_GONE_TEXT = 'Those tickets are no longer in the trash.'

export const deletedForeverText = (count: number): string => `Deleted ${plural(count, 'ticket')} forever.`

export interface ForeverQuestion {
  action: string
  question: string
  details: string[]
}

export const deleteForeverQuestion = ({ number, title }: TrashedTicket): ForeverQuestion => ({
  action: 'Delete forever',
  question: `Delete ticket #${number} forever?`,
  details: [title, "This can't be undone. Its attachments and history go too. Its branch and worktree stay."]
})

export const emptyTrashQuestion = (count: number): ForeverQuestion => ({
  action: 'Empty trash',
  question: `Delete ${plural(count, 'ticket')} forever?`,
  details: [
    count === 1
      ? "This can't be undone. Its attachments and history go too. Its branch and worktree stay."
      : "This can't be undone. Their attachments and history go too. Their branches and worktrees stay."
  ]
})
