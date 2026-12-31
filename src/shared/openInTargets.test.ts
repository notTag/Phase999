import { describe, expect, it } from 'vitest'

import { resolveAutoRunTerminal } from './openInTargets'

describe('resolveAutoRunTerminal', () => {
  it.each([
    ["the lane's own terminal", 'iterm2', 'ghostty', 'iterm2'],
    ['the Open In terminal when the lane has none', undefined, 'ghostty', 'ghostty'],
    ['Warp when Open In is an editor', undefined, 'vscode', 'warp'],
    ['Warp when the lane saved a terminal that no longer exists', 'removed', 'ghostty', 'warp']
  ])('picks %s', (_name, laneTerminalId, pickerTargetId, terminalId) => {
    expect(resolveAutoRunTerminal(laneTerminalId, pickerTargetId).id).toBe(terminalId)
  })
})
