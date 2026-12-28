import { describe, expect, it } from 'vitest'

import { createGhosttyLauncher, createWindowPerGroupLauncher, ghosttyWindowKey, groupTabsByTitle } from './launchers.js'
import { orchestratorTabTitle } from '../src/shared/orchestrator.js'
import type { SessionWindowGroup, TerminalTab } from '../src/shared/projectTypes.js'

const ticketTab: TerminalTab = { command: 'claude ticket', title: '274-In-Development-Windows' }
const orchestratorTab: TerminalTab = { command: 'claude watch', title: orchestratorTabTitle({ name: 'In Development' }, '/repo') }
const leadTab: TerminalTab = { command: 'claude lead', title: 'AUTORUN-LEAD-ORCHESTRATOR' }
const separateWindows: SessionWindowGroup[] = [
  { window: 'orchestrator', tabs: [orchestratorTab] },
  { window: 'ticket', tabs: [ticketTab] }
]
const ticketWindow: SessionWindowGroup[] = [{ window: 'ticket', tabs: [ticketTab] }]

const argvAfterSeparator = (args: string[]) => args.slice(args.indexOf('--') + 1)
const reusedWindowIdOf = (args: string[]) => argvAfterSeparator(args)[1]
const commandsOf = (args: string[]) => argvAfterSeparator(args).filter((_value, index) => index >= 2 && index % 2 === 0)

const fakeGhostty = (initialSpaceId: number | null = 7) => {
  const launches: string[][] = []
  let spaceId = initialSpaceId
  let windowsOpened = 0
  const launch = createGhosttyLauncher({
    readActiveSpaceId: async () => spaceId,
    runOsascript: async (args) => {
      launches.push(args)
      const reusedWindowId = reusedWindowIdOf(args)
      if (reusedWindowId) return reusedWindowId
      windowsOpened += 1
      return `window-${windowsOpened}`
    }
  })
  const switchSpace = (nextSpaceId: number | null) => {
    spaceId = nextSpaceId
  }
  return { launch, launches, switchSpace }
}

describe('ghosttyWindowKey', () => {
  it('keys a window by project, Space and group', () => {
    expect(ghosttyWindowKey('/repo', 7, 'ticket')).toBe('/repo|7|ticket')
    expect(ghosttyWindowKey('/repo', 7, 'orchestrator')).toBe('/repo|7|orchestrator')
    expect(ghosttyWindowKey('/repo', 7, 'lead')).toBe('/repo|7|lead')
  })

  it('keys an unreadable Space as none', () => {
    expect(ghosttyWindowKey('/repo', null, 'ticket')).toBe('/repo|none|ticket')
  })
})

describe('createGhosttyLauncher', () => {
  it('opens ticket and orchestrator tabs of one launch in separate windows', async () => {
    const ghostty = fakeGhostty()
    await ghostty.launch('/repo', separateWindows)
    expect(ghostty.launches).toHaveLength(2)
    expect(commandsOf(ghostty.launches[0])).toEqual(['claude watch; exit 0'])
    expect(commandsOf(ghostty.launches[1])).toEqual(['claude ticket; exit 0'])
    expect(ghostty.launches.map(reusedWindowIdOf)).toEqual(['', ''])
  })

  it("reuses each group's window for the same project and Space", async () => {
    const ghostty = fakeGhostty()
    await ghostty.launch('/repo', separateWindows)
    await ghostty.launch('/repo', separateWindows)
    expect(ghostty.launches.slice(2).map(reusedWindowIdOf)).toEqual(['window-1', 'window-2'])
  })

  it('opens new windows for another project', async () => {
    const ghostty = fakeGhostty()
    await ghostty.launch('/repo', ticketWindow)
    await ghostty.launch('/other', ticketWindow)
    expect(ghostty.launches.map(reusedWindowIdOf)).toEqual(['', ''])
  })

  it('opens new windows on another Space and returns to the first pair after', async () => {
    const ghostty = fakeGhostty(7)
    await ghostty.launch('/repo', ticketWindow)
    ghostty.switchSpace(8)
    await ghostty.launch('/repo', ticketWindow)
    ghostty.switchSpace(7)
    await ghostty.launch('/repo', ticketWindow)
    expect(ghostty.launches.map(reusedWindowIdOf)).toEqual(['', '', 'window-1'])
  })

  it('skips the orchestrator run when a launch has only ticket tabs', async () => {
    const ghostty = fakeGhostty()
    await ghostty.launch('/repo', ticketWindow)
    expect(ghostty.launches).toHaveLength(1)
  })

  it('adds a later handoff to the window tickets share with the orchestrator', async () => {
    const ghostty = fakeGhostty()
    await ghostty.launch('/repo', [{ window: 'orchestrator', tabs: [ticketTab, orchestratorTab] }])
    await ghostty.launch('/repo', [{ window: 'orchestrator', tabs: [ticketTab] }])
    expect(ghostty.launches.map(reusedWindowIdOf)).toEqual(['', 'window-1'])
  })

  it('keeps a separate Lead in a window of its own', async () => {
    const ghostty = fakeGhostty()
    const withLead: SessionWindowGroup[] = [...separateWindows, { window: 'lead', tabs: [leadTab] }]
    await ghostty.launch('/repo', withLead)
    await ghostty.launch('/repo', [{ window: 'lead', tabs: [leadTab] }])
    expect(ghostty.launches.map(reusedWindowIdOf)).toEqual(['', '', '', 'window-3'])
  })

  it('replaces a stored id with the one a fallback window returns', async () => {
    const returnedIds = ['window-1', 'window-9', 'window-9']
    const reusedIds: string[] = []
    const launch = createGhosttyLauncher({
      readActiveSpaceId: async () => 7,
      runOsascript: async (args) => {
        reusedIds.push(reusedWindowIdOf(args))
        return returnedIds.shift() ?? ''
      }
    })
    await launch('/repo', ticketWindow)
    await launch('/repo', ticketWindow)
    await launch('/repo', ticketWindow)
    expect(reusedIds).toEqual(['', 'window-1', 'window-9'])
  })

  it('keeps launching after a failed launch', async () => {
    let calls = 0
    const launch = createGhosttyLauncher({
      readActiveSpaceId: async () => 7,
      runOsascript: async () => {
        calls += 1
        if (calls === 1) throw new Error('osascript failed')
        return 'window-1'
      }
    })
    await expect(launch('/repo', ticketWindow)).rejects.toThrow('osascript failed')
    await expect(launch('/repo', ticketWindow)).resolves.toBeUndefined()
  })
})

describe('groupTabsByTitle', () => {
  it('keeps Open In and Resume tabs in the window of their role', () => {
    expect(groupTabsByTitle([ticketTab])).toEqual(ticketWindow)
    expect(groupTabsByTitle([orchestratorTab])).toEqual([{ window: 'orchestrator', tabs: [orchestratorTab] }])
  })
})

describe('createWindowPerGroupLauncher', () => {
  const argsForTabs = (_projectPath: string, tabs: TerminalTab[]) => tabs.map((tab) => tab.command)

  it('runs one script per group, in order', async () => {
    const scripts: string[][] = []
    const launch = createWindowPerGroupLauncher(argsForTabs, async (args) => scripts.push(args))
    await launch('/repo', separateWindows)
    expect(scripts).toEqual([['claude watch'], ['claude ticket']])
  })

  it('opens no ticket window after the orchestrator window fails', async () => {
    const scripts: string[][] = []
    const launch = createWindowPerGroupLauncher(argsForTabs, async (args) => {
      scripts.push(args)
      throw new Error('no window')
    })
    await expect(launch('/repo', separateWindows)).rejects.toThrow('no window')
    expect(scripts).toEqual([['claude watch']])
  })
})
