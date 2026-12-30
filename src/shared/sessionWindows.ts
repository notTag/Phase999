import type { TerminalTab } from './autoRun.js'
import type { OpenInTarget } from './openInTargets.js'

export interface SessionWindows {
  ticketsSeparate: boolean
  leadSeparate: boolean
}

export type SessionWindowChoice = Partial<SessionWindows>

const SESSION_WINDOW_KEYS = ['ticketsSeparate', 'leadSeparate'] as const satisfies readonly (keyof SessionWindows)[]

export const knownSessionWindows = (saved: unknown): SessionWindowChoice => {
  const savedRecord = (saved && typeof saved === 'object' ? saved : {}) as Record<string, unknown>
  const knownEntries = SESSION_WINDOW_KEYS.flatMap((key) => {
    const value = savedRecord[key]
    return typeof value === 'boolean' ? [[key, value]] : []
  })
  return Object.fromEntries(knownEntries)
}

export const isSessionWindowChoice = (value: unknown): value is SessionWindowChoice => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const choice = value as Record<string, unknown>
  return SESSION_WINDOW_KEYS.every((key) => choice[key] === undefined || typeof choice[key] === 'boolean')
}

export const sessionWindowsFor = (terminalId: string, choice: SessionWindowChoice): SessionWindows => ({
  ticketsSeparate: choice.ticketsSeparate ?? terminalId === 'ghostty',
  leadSeparate: choice.leadSeparate ?? false
})

export const openWindowHint = (terminal: Pick<OpenInTarget, 'id' | 'label'>): string => {
  if (terminal.id === 'ghostty') return ''
  if (terminal.id === 'warp') return 'Warp adds later tabs to whichever of its windows is focused.'
  return `${terminal.label} can't add tabs to a window that's already open, so this covers only sessions opened by this run.`
}

export const queuedTicketWindow = (
  terminal: Pick<OpenInTarget, 'id' | 'label'>,
  ticketRunner: string
): { isSeparate: boolean; hint: string } | undefined => {
  if (terminal.id === 'ghostty') return undefined
  if (terminal.id === 'warp') {
    return { isSeparate: false, hint: `Warp adds each ticket ${ticketRunner}'s tab to whichever of its windows is focused.` }
  }
  const hint = `${terminal.label} can't add tabs to a window that's already open, so each ticket ${ticketRunner} opens in its own window.`
  return { isSeparate: true, hint }
}

export type SessionWindow = 'orchestrator' | 'lead' | 'ticket'

export interface SessionWindowGroup {
  window: SessionWindow
  tabs: TerminalTab[]
}

export interface SessionTabs {
  ticketTabs: TerminalTab[]
  orchestratorTabs: TerminalTab[]
  leadTabs: TerminalTab[]
}

const TICKET_TABS_LAST: SessionWindow[] = ['lead', 'orchestrator', 'ticket']

export const groupSessionTabs = (
  { ticketTabs, orchestratorTabs, leadTabs }: SessionTabs,
  { ticketsSeparate, leadSeparate }: SessionWindows
): SessionWindowGroup[] => {
  const tabsByWindow: Record<SessionWindow, TerminalTab[]> = {
    orchestrator: [...(ticketsSeparate ? [] : ticketTabs), ...orchestratorTabs, ...(leadSeparate ? [] : leadTabs)],
    lead: leadSeparate ? leadTabs : [],
    ticket: ticketsSeparate ? ticketTabs : []
  }
  const groups = TICKET_TABS_LAST.map((window) => ({ window, tabs: tabsByWindow[window] }))
  return groups.filter(({ tabs }) => tabs.length > 0)
}

export const needsOwnWindows = (groups: SessionWindowGroup[], joinsFocusedWindow: boolean): boolean => {
  if (joinsFocusedWindow) return false
  return groups.some(({ window }) => window !== 'orchestrator')
}
