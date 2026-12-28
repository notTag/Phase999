import { execFile } from 'node:child_process'

import { ghosttyOsascriptArgs, itermOsascriptArgs, terminalOsascriptArgs } from './terminalLaunch.js'
import { readActiveSpaceId } from './spaces.js'
import { groupSessionTabs } from '../src/shared/sessionWindows.js'
import { isOrchestratorTabTitle } from '../src/shared/orchestrator.js'
import type { SessionWindow, SessionWindowGroup, TerminalTab } from '../src/shared/projectTypes.js'

// Hand a folder to a macOS app via Launch Services. Resolves on a successful
// hand-off; rejects (non-zero exit) when the app isn't installed, which the
// caller turns into the clipboard fallback. Arg-array exec — no shell, so the
// path can't be interpreted as a command.
export const openWithApp = (appName: string, target: string) =>
  new Promise<void>((resolve, reject) => {
    execFile('open', ['-a', appName, target], (error) => (error ? reject(error) : resolve()))
  })

// The timeout matters for Ghostty and Warp: each one's launches share a queue,
// so an osascript stuck on an unanswered Automation prompt, or an `open` Warp
// never answers, would otherwise block every later launch.
const LAUNCH_TIMEOUT_MS = 60_000

// Hand a URI to Launch Services. Same arg-array exec as openWithApp — no shell.
export const openUri = (uri: string) =>
  new Promise<void>((resolve, reject) => {
    execFile('open', [uri], { timeout: LAUNCH_TIMEOUT_MS }, (error) => (error ? reject(error) : resolve()))
  })

export const run = (bin: string, args: string[]) =>
  new Promise<string>((resolve, reject) => {
    execFile(bin, args, { timeout: LAUNCH_TIMEOUT_MS }, (error, stdout) =>
      error ? reject(error) : resolve(stdout.trim())
    )
  })

type OsascriptArgsBuilder = (projectPath: string, tabs: TerminalTab[]) => string[]

export const createWindowPerGroupLauncher =
  (osascriptArgsFor: OsascriptArgsBuilder, runOsascript: (args: string[]) => Promise<unknown>) =>
  async (projectPath: string, groups: SessionWindowGroup[]) => {
    for (const { tabs } of groups) await runOsascript(osascriptArgsFor(projectPath, tabs))
  }

const runOsascript = (args: string[]) => run('osascript', args)

export const openTerminalWithCommands = createWindowPerGroupLauncher(terminalOsascriptArgs, runOsascript)

export const openItermWithCommands = createWindowPerGroupLauncher(itermOsascriptArgs, runOsascript)

export const ghosttyWindowKey = (projectPath: string, spaceId: number | null, window: SessionWindow) =>
  `${projectPath}|${spaceId ?? 'none'}|${window}`

export const groupTabsByTitle = (tabs: TerminalTab[]): SessionWindowGroup[] => {
  const orchestratorTabs = tabs.filter((tab) => isOrchestratorTabTitle(tab.title))
  const ticketTabs = tabs.filter((tab) => !isOrchestratorTabTitle(tab.title))
  return groupSessionTabs({ ticketTabs, orchestratorTabs, leadTabs: [] }, { ticketsSeparate: true, leadSeparate: false })
}

type GhosttyLauncherDependencies = {
  runOsascript: (args: string[]) => Promise<string>
  readActiveSpaceId: () => Promise<number | null>
}

// #53: window ids live in memory only, so an app restart starts fresh windows.
// Launches run one at a time so two back-to-back handoffs can't both miss the
// stored id and open two windows. A failed launch still rejects to its caller
// but doesn't stall the queue.
// ponytail: one global queue. Launches are rare and each takes about 1s, so serializing them costs nothing.
export const createGhosttyLauncher = ({ runOsascript, readActiveSpaceId }: GhosttyLauncherDependencies) => {
  const windowIdByKey = new Map<string, string>()
  let launchQueue: Promise<unknown> = Promise.resolve()

  return (projectPath: string, groups: SessionWindowGroup[]) => {
    const launch = launchQueue.then(async () => {
      const spaceId = await readActiveSpaceId()
      for (const { window, tabs } of groups) {
        const key = ghosttyWindowKey(projectPath, spaceId, window)
        const args = ghosttyOsascriptArgs(projectPath, tabs, windowIdByKey.get(key))
        windowIdByKey.set(key, await runOsascript(args))
      }
    })
    launchQueue = launch.catch(() => undefined)
    return launch
  }
}

export const openGhosttyWithCommands = createGhosttyLauncher({ runOsascript, readActiveSpaceId })
