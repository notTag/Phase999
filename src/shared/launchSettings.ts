export interface HardwareAccelerationStatus {
  saved: boolean
  launchedWith: boolean
  forcedOff: boolean
  canRelaunch: boolean
}

export const MIN_AGENT_START_LIMIT = 1
export const MAX_AGENT_START_LIMIT = 10
export const DEFAULT_AGENT_START_LIMIT = 3

export const isAgentStartLimit = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) >= MIN_AGENT_START_LIMIT && Number(value) <= MAX_AGENT_START_LIMIT
