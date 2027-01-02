import { describe, expect, it } from 'vitest'

import {
  createSeedState,
  type Phase999State
} from './projects'
import {
  copyLanePreferences,
  createDefaultBoardPreferences,
  dismissPromptProposal,
  getBoardPreferences,
  MAX_LANE_WIDTH,
  MIN_LANE_WIDTH,
  restorePromptProposals,
  setLaneHeightWeights,
  setLaneWidth,
  TICKET_CARD_FIELDS,
  TICKET_MODAL_FIELDS,
  toggleCardField,
  toggleFilterControl,
  toggleHiddenLane,
  toggleLaneFilterChip,
  toggleLaneModalField,
  toggleLaneModalFieldInLane,
  toggleModalField,
  type BoardPreferences
} from './preferences'

describe("a clone's lane preferences (#471)", () => {
  it('start as the source lanes and keep the source as it was', () => {
    const source: BoardPreferences = {
      ...createDefaultBoardPreferences(),
      laneWidths: { idea: 300, gone: 400 },
      laneHeightWeights: { prd: 2 },
      hiddenLaneIds: ['unassigned', 'prd'],
      laneFilterChipIds: ['idea'],
      hiddenLaneModalFieldsByLane: { prd: ['agentFile'] }
    }
    const copied = copyLanePreferences(source, new Map([['idea', 'idea--1'], ['prd', 'prd--1']]))
    expect(copied).toEqual({
      ...source,
      laneWidths: { idea: 300, gone: 400, 'idea--1': 300 },
      laneHeightWeights: { prd: 2, 'prd--1': 2 },
      hiddenLaneIds: ['unassigned', 'prd', 'prd--1'],
      laneFilterChipIds: ['idea', 'idea--1'],
      hiddenLaneModalFieldsByLane: { prd: ['agentFile'], 'prd--1': ['agentFile'] }
    })
  })
})

describe('board preferences', () => {
  const stateWith = (preferences: Partial<BoardPreferences>): Phase999State => ({
    ...createSeedState(),
    boardPreferences: { '/repo': preferences as BoardPreferences }
  })

  it('fills in fields missing from preferences saved before they existed', () => {
    const preferences = getBoardPreferences(stateWith({ hiddenLaneIds: ['github-issues'] }), '/repo')
    expect(preferences.hiddenLaneIds).toEqual(['github-issues', 'no-workflow'])
    expect(preferences.laneWidths).toEqual({})
    expect(preferences.laneHeightWeights).toEqual({})
    expect(preferences.cardFields).toContain('description')
  })

  it('defaults an unknown project to every card field visible and only No Workflow hidden', () => {
    const preferences = getBoardPreferences(createSeedState(), '/never-opened')
    expect(preferences.hiddenLaneIds).toEqual(['no-workflow'])
    expect(preferences.cardFields).toHaveLength(TICKET_CARD_FIELDS.length)
  })

  it('shows card fields added since the preferences were saved, keeping ones switched off', () => {
    const savedBeforeTracking = getBoardPreferences(stateWith({ cardFields: ['number', 'branch'] }), '/repo')
    expect(savedBeforeTracking.cardFields).toEqual(['number', 'branch', 'worktree', 'pullRequest', 'version', 'laneTime'])

    const switchedOffAfterTracking = toggleCardField(savedBeforeTracking, 'worktree')
    const reread = getBoardPreferences(stateWith(switchedOffAfterTracking), '/repo')
    expect(reread.cardFields).not.toContain('worktree')
    expect(reread.cardFields).toContain('pullRequest')
  })

  it('shows the version field on preferences saved before it shipped', () => {
    const savedBeforeVersion = stateWith({
      cardFields: ['number'],
      knownCardFields: ['number', 'description', 'assignee', 'labels', 'checklist', 'branch', 'worktree', 'pullRequest']
    })
    expect(getBoardPreferences(savedBeforeVersion, '/repo').cardFields).toEqual(['number', 'version', 'laneTime'])
  })

  it('toggles the card time in lane and the modal time in lanes independently', () => {
    const cardOff = toggleCardField(createDefaultBoardPreferences(), 'laneTime')
    expect(cardOff.cardFields).not.toContain('laneTime')
    expect(cardOff.hiddenModalFields).toContain('laneTimes')

    const modalOn = toggleModalField(createDefaultBoardPreferences(), 'laneTimes')
    expect(modalOn.hiddenModalFields).not.toContain('laneTimes')
    expect(modalOn.cardFields).toContain('laneTime')
  })

  it('hides the modal time in lanes by default, once, on boards saved before it was', () => {
    expect(createDefaultBoardPreferences().hiddenModalFields).toEqual(['laneTimes'])
    const savedBefore = getBoardPreferences(stateWith({ hiddenModalFields: ['labels'] }), '/repo')
    expect(savedBefore.hiddenModalFields).toEqual(['labels', 'laneTimes'])
    const shownAgain = toggleModalField(savedBefore, 'laneTimes')
    expect(getBoardPreferences(stateWith(shownAgain), '/repo').hiddenModalFields).toEqual(['labels'])
  })

  it('labels the checklist fields as action items', () => {
    const modalLabel = TICKET_MODAL_FIELDS.find((field) => field.id === 'checklist')?.label
    const cardLabel = TICKET_CARD_FIELDS.find((field) => field.id === 'checklist')?.label
    expect(modalLabel).toBe('Action Item List')
    expect(cardLabel).toBe('Action Item progress')
  })

  it('#482 hides No Workflow until the user shows it, and then keeps it shown', () => {
    const savedBefore = getBoardPreferences(stateWith({ hiddenLaneIds: ['prd'] }), '/repo')
    expect(savedBefore.hiddenLaneIds).toEqual(['prd', 'no-workflow'])
    const savedWithoutLanes = getBoardPreferences(stateWith({ laneFilterChipIds: ['prd'] }), '/repo')
    expect(savedWithoutLanes.hiddenLaneIds).toEqual(['no-workflow'])

    const shown = toggleHiddenLane(savedBefore, 'no-workflow')
    const reread = getBoardPreferences(stateWith(shown), '/repo')
    expect(reread.hiddenLaneIds).toEqual(['prd'])
    const hiddenAgain = toggleHiddenLane(reread, 'no-workflow')
    expect(getBoardPreferences(stateWith(hiddenAgain), '/repo').hiddenLaneIds).toEqual(['prd', 'no-workflow'])
  })

  it('toggles a lane out of view and back', () => {
    const hidden = toggleHiddenLane(createDefaultBoardPreferences(), 'github-issues')
    expect(hidden.hiddenLaneIds).toEqual(['no-workflow', 'github-issues'])
    expect(toggleHiddenLane(hidden, 'github-issues').hiddenLaneIds).toEqual(['no-workflow'])
  })

  it('starts with no lane chips, on new boards and on preferences saved before they existed', () => {
    expect(createDefaultBoardPreferences().laneFilterChipIds).toEqual([])
    expect(getBoardPreferences(stateWith({ hiddenLaneIds: ['prd'] }), '/repo').laneFilterChipIds).toEqual([])
  })

  it('adds and removes a lane chip without changing which columns are hidden', () => {
    const original = toggleHiddenLane(createDefaultBoardPreferences(), 'prd')
    const added = toggleLaneFilterChip(original, 'prd')
    expect(added.laneFilterChipIds).toEqual(['prd'])
    expect(added.hiddenLaneIds).toEqual(['no-workflow', 'prd'])

    const removed = toggleLaneFilterChip(added, 'prd')
    expect(removed.laneFilterChipIds).toEqual([])
    expect(removed.hiddenLaneIds).toEqual(['no-workflow', 'prd'])
  })

  it('toggles a card field off without touching the others', () => {
    const preferences = toggleCardField(createDefaultBoardPreferences(), 'description')
    expect(preferences.cardFields).not.toContain('description')
    expect(preferences.cardFields).toContain('number')
  })

  it('reads preferences saved before modal fields could be hidden with only the default-hidden ones hidden', () => {
    const savedBeforeModalFields = getBoardPreferences(stateWith({ hiddenLaneIds: [] }), '/repo')
    expect(savedBeforeModalFields.hiddenModalFields).toEqual(['laneTimes'])
  })

  it('sets the height weights of a resized pair and leaves other lanes alone', () => {
    const original = { ...createDefaultBoardPreferences(), laneHeightWeights: { idea: 0.7, todo: 1 } }
    const resized = setLaneHeightWeights(original, { todo: 1.4, done: 0.6 })
    expect(resized.laneHeightWeights).toEqual({ idea: 0.7, todo: 1.4, done: 0.6 })
    expect(original.laneHeightWeights).toEqual({ idea: 0.7, todo: 1 })
  })

  it('hides a modal field and shows it again', () => {
    const original = createDefaultBoardPreferences()
    const hidden = toggleModalField(original, 'labels')
    expect(hidden.hiddenModalFields).toEqual(['laneTimes', 'labels'])
    expect(toggleModalField(hidden, 'labels').hiddenModalFields).toEqual(original.hiddenModalFields)
  })

  it('reads preferences saved before lane settings fields could be hidden with only Counts as closed hidden', () => {
    const savedBeforeLaneFields = getBoardPreferences(stateWith({ hiddenLaneIds: [] }), '/repo')
    expect(savedBeforeLaneFields.hiddenLaneModalFields).toEqual(['closesTicket'])
    expect(savedBeforeLaneFields.hiddenLaneModalFieldsByLane).toEqual({})
  })

  it('hides Counts as closed by default, once, on boards saved before it was', () => {
    expect(createDefaultBoardPreferences().hiddenLaneModalFields).toEqual(['closesTicket'])
    const savedBefore = getBoardPreferences(stateWith({ hiddenLaneModalFields: ['worktrees'] }), '/repo')
    expect(savedBefore.hiddenLaneModalFields).toEqual(['worktrees', 'closesTicket'])
    const shownAgain = toggleLaneModalField(savedBefore, 'closesTicket')
    expect(getBoardPreferences(stateWith(shownAgain), '/repo').hiddenLaneModalFields).toEqual(['worktrees'])
  })

  it('loads preferences that still list removed lane settings fields', () => {
    const savedWithRemovedFields = JSON.parse(
      '{"hiddenLaneModalFields":["output","agentSetsVersion"],"hiddenLaneModalFieldsByLane":{"idea":["output"]}}'
    )
    const preferences = getBoardPreferences(stateWith(savedWithRemovedFields), '/repo')
    expect(preferences.hiddenLaneModalFields).toEqual(['output', 'agentSetsVersion', 'closesTicket'])
    expect(preferences.hiddenLaneModalFieldsByLane).toEqual({ idea: ['output'] })
  })

  it('hides a filter bar control and shows it again', () => {
    const original = createDefaultBoardPreferences()
    const hidden = toggleFilterControl(original, 'lanes')
    expect(hidden.hiddenFilterControls).toEqual(['mine', 'lanes'])
    expect(toggleFilterControl(hidden, 'lanes').hiddenFilterControls).toEqual(['mine'])
  })

  it('hides the Assigned to me filter by default', () => {
    expect(createDefaultBoardPreferences().hiddenFilterControls).toEqual(['mine'])
    expect(getBoardPreferences(stateWith({}), '/other-repo').hiddenFilterControls).toEqual(['mine'])
  })

  it('reads preferences saved before filter controls could be hidden with only Assigned to me hidden', () => {
    const savedBeforeFilterControls = getBoardPreferences(stateWith({ hiddenLaneIds: [] }), '/repo')
    expect(savedBeforeFilterControls.hiddenFilterControls).toEqual(['mine'])
  })

  it('hides Assigned to me once on preferences saved before it was hidden by default', () => {
    const legacy = getBoardPreferences(stateWith({ hiddenFilterControls: ['noStatus'] }), '/repo')
    expect(legacy.hiddenFilterControls).toEqual(['noStatus', 'mine'])
    expect(legacy.knownFilterControls).toContain('mine')
  })

  it('keeps Assigned to me shown after the user turns it back on', () => {
    const legacy = getBoardPreferences(stateWith({ hiddenFilterControls: [] }), '/repo')
    const reshown = toggleFilterControl(legacy, 'mine')
    const reloaded = getBoardPreferences(stateWith(reshown), '/repo')
    expect(reloaded.hiddenFilterControls).toEqual([])
  })

  it('hides a lane settings field on the whole board and shows it again', () => {
    const original = createDefaultBoardPreferences()
    const hidden = toggleLaneModalField(original, 'worktrees')
    expect(hidden.hiddenLaneModalFields).toEqual(['closesTicket', 'worktrees'])
    expect(toggleLaneModalField(hidden, 'worktrees').hiddenLaneModalFields).toEqual(['closesTicket'])
  })

  it('hides a lane settings field in one lane only and shows it again', () => {
    const original = createDefaultBoardPreferences()
    const hiddenInIdea = toggleLaneModalFieldInLane(original, 'idea', 'agentPrompt')
    const alsoHiddenInDone = toggleLaneModalFieldInLane(hiddenInIdea, 'done', 'nextLane')
    expect(alsoHiddenInDone.hiddenLaneModalFieldsByLane).toEqual({ idea: ['agentPrompt'], done: ['nextLane'] })
    expect(alsoHiddenInDone.hiddenLaneModalFields).toEqual(original.hiddenLaneModalFields)

    const shownAgainInIdea = toggleLaneModalFieldInLane(alsoHiddenInDone, 'idea', 'agentPrompt')
    expect(shownAgainInIdea.hiddenLaneModalFieldsByLane).toEqual({ idea: [], done: ['nextLane'] })
  })

  it('dismisses a prompt proposal, drops entries of files that are gone, and restores it', () => {
    const original = { ...createDefaultBoardPreferences(), dismissedPromptProposals: ['a@1', 'gone@1'] }
    const dismissed = dismissPromptProposal(original, 'b@2', ['a@1', 'b@2', 'c@3'])
    expect(dismissed.dismissedPromptProposals).toEqual(['a@1', 'b@2'])
    expect(restorePromptProposals(dismissed, ['a@1']).dismissedPromptProposals).toEqual(['b@2'])
  })

  it('clamps a lane width dragged past either limit', () => {
    expect(setLaneWidth(createDefaultBoardPreferences(), 'idea', 10).laneWidths.idea).toBe(MIN_LANE_WIDTH)
    expect(setLaneWidth(createDefaultBoardPreferences(), 'idea', 9999).laneWidths.idea).toBe(MAX_LANE_WIDTH)
    expect(setLaneWidth(createDefaultBoardPreferences(), 'idea', 320.4).laneWidths.idea).toBe(320)
  })
})
