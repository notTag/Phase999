import { describe, expect, it, vi } from 'vitest'

import type { KillSignal } from './agentSessionKill.js'
import { closeEndedTab, closeTabOsascriptArgs, endAndCloseTab, findTab, findTabOsascriptArgs, pidsBesidesLoginShell } from './terminalTabClose.js'

const HOSTILE_TITLE = `385 "quoted" \\ it's 🚀 · end tell`
const scriptOf = (args: string[] = []) => args.slice(0, args.indexOf('--')).filter((arg) => arg !== '-e')
const argvOf = (args: string[] = []) => args.slice(args.indexOf('--') + 1)

describe('tab scripts', () => {
  it.each([
    ['ghostty', 'Ghostty', '«class GTno» of t is wantedTitle', 'close tab t'],
    ['iterm2', 'iTerm', 'name of s is wantedTitle', 'close s'],
    ['terminal', 'Terminal', 'custom title of t is wantedTitle', 'close w']
  ])('matches a %s tab by its whole title, case-sensitive, without launching the app', (targetId, appName, match, closeVerb) => {
    const findArgs = findTabOsascriptArgs(targetId, HOSTILE_TITLE)
    const closeArgs = closeTabOsascriptArgs(targetId, HOSTILE_TITLE, 'ref-1')
    for (const args of [findArgs, closeArgs]) {
      const script = scriptOf(args)
      expect(script[1]).toBe(`if application "${appName}" is not running then return ""`)
      expect(script).toContain('considering case')
      expect(script.join('\n')).toContain(match)
      expect(script.join('\n')).not.toContain('quoted')
    }
    expect(argvOf(findArgs)).toEqual([HOSTILE_TITLE, ''])
    expect(argvOf(closeArgs)).toEqual([HOSTILE_TITLE, 'ref-1'])
    expect(scriptOf(closeArgs)).toContain(closeVerb)
    expect(scriptOf(findArgs)).not.toContain(closeVerb)
  })

  it.each(['iterm2', 'terminal'])('keeps following a %s tab whose title changes once its agent ends', (targetId) => {
    const matchLine = scriptOf(closeTabOsascriptArgs(targetId, 't', 'ref-1')).find((line) => line.includes('is wantedTitle'))
    expect(matchLine).toMatch(/^if \(wantedReference is "" and .+ is wantedTitle\) or \(.+ is wantedReference\) then$/)
  })

  it('presses ⌘W in Terminal only after checking the front tab', () => {
    const script = scriptOf(closeTabOsascriptArgs('terminal', 't', '/dev/ttys001'))
    const guardIndex = script.findIndex((line) => line.startsWith('if not (frontmost and ') && line.includes('tty of selected tab of front window'))
    const keystrokeIndex = script.findIndex((line) => line.includes('keystroke "w"'))
    expect(guardIndex).toBeGreaterThan(-1)
    expect(keystrokeIndex).toBeGreaterThan(guardIndex)
  })

  it('has no script for Warp or an unknown id', () => {
    expect(findTabOsascriptArgs('warp', 't')).toBeUndefined()
    expect(closeTabOsascriptArgs('constructor', 't', 'r')).toBeUndefined()
  })
})

describe('pidsBesidesLoginShell', () => {
  it('keeps login and its shell', () => {
    const psOutput = ['  10     1 Ss   login', '  11    10 S    zsh', '  12    11 S+   claude', '  13    12 S+   node'].join('\n')
    expect(pidsBesidesLoginShell(psOutput)).toEqual([12, 13])
  })

  it('keeps a shell started without login, and still ends orphans', () => {
    const psOutput = ['  20     1 Ss   zsh', '  21    20 S+   claude', '  22     1 S    node'].join('\n')
    expect(pidsBesidesLoginShell(psOutput)).toEqual([21, 22])
  })

  it('returns nothing for an empty listing and refuses one without a login shell', () => {
    expect(pidsBesidesLoginShell('\n')).toEqual([])
    expect(() => pidsBesidesLoginShell('  31    30 S+   claude')).toThrow("login shell wasn't found")
  })
})

const LOGIN_SHELL = '  10     1 Ss   login\n  11    10 S    zsh'
const WITH_AGENT = `${LOGIN_SHELL}\n  12    11 S+   claude`

const setUp = (listings: string[], processes: string[], closeAnswer: string | Error = 'closed') => {
  const signals: { pids: number[]; signal: KillSignal }[] = []
  const closes: string[][] = []
  const nextOf = (answers: string[]) => (answers.length > 1 ? answers.shift()! : answers[0])
  const listTtyProcesses = vi.fn(async (_ttyName: string) => nextOf(processes))
  const dependencies = {
    runOsascript: async (args: string[]) => {
      const isClose = scriptOf(args).some((line) => line.startsWith('close '))
      if (!isClose) return nextOf(listings)
      closes.push(argvOf(args))
      if (closeAnswer instanceof Error) throw closeAnswer
      return closeAnswer
    },
    listTtyProcesses,
    signal: async (pids: number[], signal: KillSignal) => void signals.push({ pids, signal }),
    sleep: async () => undefined
  }
  return { dependencies, signals, closes, listTtyProcesses }
}
const TAB = 'tab-1|/dev/ttys007|1'

describe('findTab', () => {
  it.each([
    ['', { outcome: 'not-found' }],
    [TAB, { outcome: 'found', reference: 'tab-1' }],
    [`${TAB}\ntab-2|/dev/ttys008|1`, { outcome: 'ambiguous' }],
    ['tab-1|/dev/ttys007|2', { outcome: 'split-panes' }]
  ])('reads %j', async (listing, expected) => {
    expect(await findTab('ghostty', 't', setUp([listing], ['']).dependencies)).toEqual(expected)
  })

  it('hides the script text when the terminal does not answer', async () => {
    const runOsascript = async () => Promise.reject(new Error('Command failed: osascript -e on run argv'))
    await expect(findTab('ghostty', 't', { runOsascript })).rejects.toThrow("Ghostty didn't list its tabs")
  })
})

describe('endAndCloseTab', () => {
  const closeWith = ({ dependencies }: ReturnType<typeof setUp>) => endAndCloseTab('ghostty', 't', 'tab-1', dependencies)

  it('ends the agent, never the login shell, then closes the tab by its reference', async () => {
    const context = setUp([TAB, TAB, ''], [WITH_AGENT, LOGIN_SHELL])
    expect(await closeWith(context)).toEqual({ outcome: 'closed' })
    expect(context.signals).toEqual([{ pids: [12], signal: 'TERM' }])
    expect(context.closes).toEqual([['t', 'tab-1']])
    expect(context.listTtyProcesses).toHaveBeenCalledWith('ttys007')
  })

  it('stops signalling once the tab closed itself, even if its tty is in use again', async () => {
    const context = setUp([TAB, ''], [WITH_AGENT, WITH_AGENT])
    expect(await closeWith(context)).toEqual({ outcome: 'closed' })
    expect(context.signals).toEqual([{ pids: [12], signal: 'TERM' }])
  })

  it('leaves the tab open when the agent survives', async () => {
    const context = setUp([TAB], [WITH_AGENT])
    expect(await closeWith(context)).toMatchObject({ outcome: 'not-ended', isStillRunning: true })
    expect(context.signals.map(({ signal }) => signal)).toEqual(['TERM', 'KILL'])
    expect(context.closes).toEqual([])
  })

  it.each(['tab-1|missing value|1', 'tab-1||1', 'tab-1|/dev/tty|1'])('signals and closes nothing on an unreadable tty: %s', async (listing) => {
    const context = setUp([listing], [WITH_AGENT])
    expect(await closeWith(context)).toMatchObject({ outcome: 'not-ended' })
    expect(context.signals).toEqual([])
    expect(context.closes).toEqual([])
  })

  it('never reads the stale tty of a finished Terminal tab', async () => {
    const context = setUp(['/dev/ttys007|none|1', ''], [WITH_AGENT])
    expect(await closeWith(context)).toEqual({ outcome: 'closed' })
    expect(context.listTtyProcesses).not.toHaveBeenCalled()
    expect(context.signals).toEqual([])
  })

  it.each([
    ['closed', 'still-open'],
    ['needs-accessibility', 'needs-accessibility'],
    [new Error('timed out'), 'still-open']
  ])('reports a tab that stays open after %s', async (closeAnswer, outcome) => {
    expect(await closeWith(setUp([TAB], [LOGIN_SHELL], closeAnswer))).toEqual({ outcome })
  })
})

describe('closeEndedTab', () => {
  const retryWith = ({ dependencies }: ReturnType<typeof setUp>) => closeEndedTab('ghostty', 't', 'tab-1', dependencies)

  it('closes a tab left at its login shell', async () => {
    const context = setUp([TAB, ''], [LOGIN_SHELL])
    expect(await retryWith(context)).toEqual({ outcome: 'closed' })
    expect(context.closes).toEqual([['t', 'tab-1']])
  })

  it('leaves work started in the tab since then alone', async () => {
    const context = setUp([TAB], [WITH_AGENT])
    expect(await retryWith(context)).toEqual({ outcome: 'in-use' })
    expect(context.signals).toEqual([])
    expect(context.closes).toEqual([])
  })
})
