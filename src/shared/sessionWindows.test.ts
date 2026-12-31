import { describe, expect, it } from 'vitest'

import { groupSessionTabs, isSessionWindowChoice, knownSessionWindows, needsOwnWindows, sessionWindowsFor, type SessionWindowGroup } from './sessionWindows'

const ticket = { command: 'ticket' }
const orchestrator = { command: 'orchestrator' }
const lead = { command: 'lead' }
const sessionTabs = { ticketTabs: [ticket], orchestratorTabs: [orchestrator], leadTabs: [lead] }

describe('groupSessionTabs', () => {
  it.each([
    [true, false, [{ window: 'orchestrator', tabs: [orchestrator, lead] }, { window: 'ticket', tabs: [ticket] }]],
    [false, false, [{ window: 'orchestrator', tabs: [ticket, orchestrator, lead] }]],
    [false, true, [{ window: 'lead', tabs: [lead] }, { window: 'orchestrator', tabs: [ticket, orchestrator] }]],
    [
      true,
      true,
      [
        { window: 'lead', tabs: [lead] },
        { window: 'orchestrator', tabs: [orchestrator] },
        { window: 'ticket', tabs: [ticket] }
      ]
    ]
  ])('tickets separate %s, Lead separate %s', (ticketsSeparate, leadSeparate, groups) => {
    expect(groupSessionTabs(sessionTabs, { ticketsSeparate, leadSeparate })).toEqual(groups)
  })

  it('drops groups with no tabs', () => {
    const onlyTickets = { ticketTabs: [ticket], orchestratorTabs: [], leadTabs: [] }
    const groups = groupSessionTabs(onlyTickets, { ticketsSeparate: true, leadSeparate: true })
    expect(groups).toEqual([{ window: 'ticket', tabs: [ticket] }])
  })
})

describe('sessionWindowsFor', () => {
  it.each([
    ['ghostty', true],
    ['terminal', false],
    ['iterm2', false],
    ['warp', false]
  ])('defaults %s to its layout today', (terminalId, ticketsSeparate) => {
    expect(sessionWindowsFor(terminalId, {})).toEqual({ ticketsSeparate, leadSeparate: false })
  })

  it('puts the choice over the default', () => {
    expect(sessionWindowsFor('ghostty', { ticketsSeparate: false })).toEqual({ ticketsSeparate: false, leadSeparate: false })
  })
})

describe('knownSessionWindows', () => {
  it('keeps only booleans under known names', () => {
    expect(knownSessionWindows({ ticketsSeparate: false, leadSeparate: 'yes', other: true })).toEqual({ ticketsSeparate: false })
    expect(knownSessionWindows(undefined)).toEqual({})
  })
})

describe('needsOwnWindows', () => {
  const ticketGroup: SessionWindowGroup = { window: 'ticket', tabs: [ticket] }
  const orchestratorGroup: SessionWindowGroup = { window: 'orchestrator', tabs: [orchestrator] }
  const leadGroup: SessionWindowGroup = { window: 'lead', tabs: [lead] }

  it.each([
    ['two groups', [orchestratorGroup, ticketGroup], false, true],
    ['two groups from a handoff', [orchestratorGroup, ticketGroup], true, false],
    ['separate tickets alone', [ticketGroup], false, true],
    ['separate tickets alone from a handoff', [ticketGroup], true, false],
    ['a separate Lead alone', [leadGroup], false, true],
    ['one shared group', [orchestratorGroup], false, false]
  ])('%s', (_case, groups, joinsFocusedWindow, expected) => {
    expect(needsOwnWindows(groups, joinsFocusedWindow)).toBe(expected)
  })
})

describe('isSessionWindowChoice', () => {
  it.each([[{}], [{ ticketsSeparate: true }], [{ ticketsSeparate: false, leadSeparate: true }]])('accepts %j', (choice) => {
    expect(isSessionWindowChoice(choice)).toBe(true)
  })

  it.each([[null], ['ticketsSeparate'], [[]], [{ leadSeparate: 'yes' }], [{ ticketsSeparate: null }]])('refuses %j', (choice) => {
    expect(isSessionWindowChoice(choice)).toBe(false)
  })
})
