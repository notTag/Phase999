export const QUESTION_ASKERS = ['ticket-agent', 'lane-orchestrator', 'lead'] as const
export type QuestionAsker = (typeof QUESTION_ASKERS)[number]

export type QuestionState = 'open' | 'answered' | 'over' | 'withdrawn'
export type QuestionOverReason = 'moved' | 'deleted'

export interface Question {
  id: string
  projectPath: string
  ticketId?: string
  ticketNumber?: number
  laneId?: string
  asker: QuestionAsker
  sessionId?: string
  question: string
  recommendation?: string
  outlivesLane: boolean
  state: QuestionState
  answer?: string
  overReason?: QuestionOverReason
  askedAt: string
  answeredAt?: string
  deliveredAt?: string
  endedAt?: string
}

export interface QuestionChange {
  changed: boolean
  question: Question
}

export type NewQuestion = Pick<Question, 'projectPath' | 'ticketId' | 'laneId' | 'asker' | 'sessionId' | 'question' | 'recommendation'> & {
  outlivesLane?: boolean
}

export const isBlankText = (text: string): boolean => !/[^ \t\r\n]/.test(text)

export const isQuestionAsker = (value: unknown): value is QuestionAsker => QUESTION_ASKERS.some((asker) => asker === value)

export const boardQuestionRefusal = ({ asker, laneId }: Pick<NewQuestion, 'asker' | 'laneId'>): string | undefined => {
  if (asker === 'ticket-agent') return "A ticket agent's question needs a ticket."
  if (asker === 'lane-orchestrator' && !laneId) return "A lane orchestrator's question about the board needs a lane."
  if (asker === 'lead' && laneId) return "The Lead's question about the board can't have a lane."
  return undefined
}
