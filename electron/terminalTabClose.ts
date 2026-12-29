import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import type { TabClose, TabFind } from '../src/shared/projectTypes.js'
import { endProcesses, localProcessHost, sleepFor, type ProcessHost } from './agentSessionKill.js'
import { osascriptArgs } from './terminalLaunch.js'

const execFileAsync = promisify(execFile)

const FIELD_SEPARATOR = '|'
const NO_PROCESSES = 'none'
const TTY_PATH = /^\/dev\/(ttys\d+)$/
const CLOSE_POLLS = 10
const CLOSE_POLL_MS = 200
const KEYSTROKES_NOT_ALLOWED = 1002
const ANSWER_TIMEOUT_SECONDS = 10

interface TabScript {
  appName: string
  loopLines: string[]
  isWantedTab: string
  reference: string
  readTtyLines: string[]
  paneCount: string
  closeLines: string[]
}

const TERMINAL_REFERENCE = '((id of w) as text) & ":" & (tty of t)'
const TERMINAL_FRONT_TAB_IS_WANTED =
  'frontmost and (((id of front window) as text) & ":" & (tty of selected tab of front window)) is wantedReference'

const TAB_SCRIPTS: Record<string, TabScript> = {
  ghostty: {
    appName: 'Ghostty',
    loopLines: ['repeat with w in windows', 'repeat with t in tabs of w'],
    isWantedTab: '«class GTno» of t is wantedTitle and (wantedReference is "" or id of t is wantedReference)',
    reference: 'id of t',
    readTtyLines: ['set tabTty to tty of focused terminal of t'],
    paneCount: 'count of terminals of t',
    closeLines: ['close tab t', 'return "closed"']
  },
  iterm2: {
    appName: 'iTerm',
    loopLines: ['repeat with w in windows', 'repeat with t in tabs of w', 'repeat with s in sessions of t'],
    isWantedTab: '(wantedReference is "" and name of s is wantedTitle) or (id of s is wantedReference)',
    reference: 'id of s',
    readTtyLines: ['set tabTty to tty of s'],
    paneCount: '1',
    closeLines: ['close s', 'return "closed"']
  },
  terminal: {
    appName: 'Terminal',
    loopLines: ['repeat with w in windows', 'repeat with t in tabs of w'],
    isWantedTab: `(wantedReference is "" and custom title of t is wantedTitle) or ((${TERMINAL_REFERENCE}) is wantedReference)`,
    reference: TERMINAL_REFERENCE,
    readTtyLines: [
      'set tabTty to tty of t',
      `if (count of processes of t) is 0 then set tabTty to "${NO_PROCESSES}"`
    ],
    paneCount: '1',
    closeLines: [
      'if (count of tabs of w) is 1 then',
      'close w',
      'return "closed"',
      'end if',
      'set targetWindow to contents of w',
      'set selected of t to true',
      'set miniaturized of targetWindow to false',
      'set index of targetWindow to 1',
      'activate',
      'repeat 20 times',
      `if ${TERMINAL_FRONT_TAB_IS_WANTED} then exit repeat`,
      'delay 0.1',
      'end repeat',
      `if not (${TERMINAL_FRONT_TAB_IS_WANTED}) then return "still-open"`,
      'try',
      'tell application "System Events" to keystroke "w" using command down',
      'on error number errorNumber',
      `if errorNumber is ${KEYSTROKES_NOT_ALLOWED} then return "needs-accessibility"`,
      'return "still-open"',
      'end try',
      'return "closed"'
    ]
  }
}

const tabScriptOf = (targetId: string): TabScript | undefined =>
  Object.hasOwn(TAB_SCRIPTS, targetId) ? TAB_SCRIPTS[targetId] : undefined

const forEachWantedTab = (script: TabScript, wantedTabLines: string[]): string[] => [
  'on run argv',
  `if application "${script.appName}" is not running then return ""`,
  'set wantedTitle to item 1 of argv',
  'set wantedReference to item 2 of argv',
  'set foundTabs to {}',
  `with timeout of ${ANSWER_TIMEOUT_SECONDS} seconds`,
  `tell application "${script.appName}"`,
  'considering case',
  ...script.loopLines,
  `if ${script.isWantedTab} then`,
  ...wantedTabLines,
  'end if',
  ...script.loopLines.map(() => 'end repeat'),
  'end considering',
  'end tell',
  'end timeout',
  "set AppleScript's text item delimiters to linefeed",
  'return foundTabs as text',
  'end run'
]

export const findTabOsascriptArgs = (targetId: string, title: string, reference = ''): string[] | undefined => {
  const script = tabScriptOf(targetId)
  if (!script) return undefined
  const recordTabLines = [
    ...script.readTtyLines,
    `set end of foundTabs to (${script.reference}) & "${FIELD_SEPARATOR}" & tabTty & "${FIELD_SEPARATOR}" & (${script.paneCount})`
  ]
  return osascriptArgs(forEachWantedTab(script, recordTabLines), [title, reference])
}

export const closeTabOsascriptArgs = (targetId: string, title: string, reference: string): string[] | undefined => {
  const script = tabScriptOf(targetId)
  return script && osascriptArgs(forEachWantedTab(script, script.closeLines), [title, reference])
}

interface FoundTab {
  reference: string
  tty: string
  paneCount: number
}

const parseFoundTabs = (listing: string): FoundTab[] =>
  listing
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [reference, tty, paneCount] = line.split(FIELD_SEPARATOR)
      return { reference, tty, paneCount: Number(paneCount) }
    })

interface TtyProcess {
  pid: number
  parentPid: number
  isSessionLeader: boolean
  isLogin: boolean
}

const parseTtyProcess = (line: string): TtyProcess => {
  const [pid, parentPid, state = '', ...nameWords] = line.trim().split(/\s+/)
  return {
    pid: Number(pid),
    parentPid: Number(parentPid),
    isSessionLeader: state.includes('s'),
    isLogin: nameWords.join(' ') === 'login'
  }
}

export const pidsBesidesLoginShell = (psOutput: string): number[] => {
  const processes = psOutput.split('\n').filter((line) => line.trim()).map(parseTtyProcess)
  if (processes.length === 0) return []
  const sessionLeader = processes.find(({ isSessionLeader }) => isSessionLeader)
  if (!sessionLeader) throw new Error("its tab's login shell wasn't found")
  const isLoginShell = ({ pid, parentPid }: TtyProcess) =>
    pid === sessionLeader.pid || (sessionLeader.isLogin && parentPid === sessionLeader.pid)
  return processes.filter((ttyProcess) => !isLoginShell(ttyProcess)).map(({ pid }) => pid)
}

const listTtyProcesses = async (ttyName: string): Promise<string> => {
  try {
    const { stdout } = await execFileAsync('/bin/ps', ['-o', 'pid=,ppid=,stat=,ucomm=', '-t', ttyName])
    return stdout
  } catch (error) {
    const foundNoProcesses = (error as { code?: unknown }).code === 1
    if (foundNoProcesses) return ''
    throw error
  }
}

export interface TabCloseDependencies {
  runOsascript: (args: string[]) => Promise<string>
  listTtyProcesses?: (ttyName: string) => Promise<string>
  signal?: ProcessHost['signal']
  sleep?: (delayMs: number) => Promise<void>
}

const listTabs = async (
  targetId: string,
  title: string,
  reference: string,
  { runOsascript }: TabCloseDependencies
): Promise<FoundTab[]> => {
  const args = findTabOsascriptArgs(targetId, title, reference)
  if (!args) throw new Error('That terminal cannot close its tabs.')
  try {
    return parseFoundTabs(await runOsascript(args))
  } catch {
    throw new Error(`${TAB_SCRIPTS[targetId].appName} didn't list its tabs`)
  }
}

export const findTab = async (targetId: string, title: string, dependencies: TabCloseDependencies): Promise<TabFind> => {
  const tabs = await listTabs(targetId, title, '', dependencies)
  if (tabs.length === 0) return { outcome: 'not-found' }
  if (tabs.length > 1) return { outcome: 'ambiguous' }
  const [tab] = tabs
  return tab.paneCount > 1 ? { outcome: 'split-panes' } : { outcome: 'found', reference: tab.reference }
}

const openTabOf = async (
  targetId: string,
  title: string,
  reference: string,
  dependencies: TabCloseDependencies
): Promise<FoundTab | undefined> => {
  const tabs = await listTabs(targetId, title, reference, dependencies)
  if (tabs.length > 1) throw new Error('more than one tab matches')
  return tabs[0]
}

const agentPidsIn = async (
  targetId: string,
  title: string,
  reference: string,
  dependencies: TabCloseDependencies
): Promise<number[]> => {
  const tab = await openTabOf(targetId, title, reference, dependencies)
  if (!tab || tab.tty === NO_PROCESSES) return []
  const ttyName = TTY_PATH.exec(tab.tty)?.[1]
  if (!ttyName) throw new Error("its terminal didn't say which processes it runs")
  const listProcessesOn = dependencies.listTtyProcesses ?? listTtyProcesses
  return pidsBesidesLoginShell(await listProcessesOn(ttyName))
}

const closeTab = async (
  targetId: string,
  title: string,
  reference: string,
  dependencies: TabCloseDependencies
): Promise<TabClose> => {
  const { runOsascript, sleep = sleepFor } = dependencies
  const closeArgs = closeTabOsascriptArgs(targetId, title, reference) ?? []
  const closeAnswer = await runOsascript(closeArgs).catch(() => 'unanswered')
  if (closeAnswer === 'needs-accessibility') return { outcome: 'needs-accessibility' }
  const pollCount = closeAnswer === 'unanswered' ? 1 : CLOSE_POLLS
  for (let poll = 0; poll < pollCount; poll += 1) {
    const tab = await openTabOf(targetId, title, reference, dependencies).catch(() => 'unlisted')
    if (!tab) return { outcome: 'closed' }
    await sleep(CLOSE_POLL_MS)
  }
  return { outcome: 'still-open' }
}

export const endAndCloseTab = async (
  targetId: string,
  title: string,
  reference: string,
  dependencies: TabCloseDependencies
): Promise<TabClose> => {
  const { sleep = sleepFor, signal = localProcessHost.signal } = dependencies
  const agentPids = () => agentPidsIn(targetId, title, reference, dependencies)
  const end = await endProcesses(signal, agentPids, sleep)
  if (end.outcome === 'failed') return { outcome: 'not-ended', isStillRunning: end.isStillRunning, error: end.error }
  return closeTab(targetId, title, reference, dependencies)
}

export const closeEndedTab = async (
  targetId: string,
  title: string,
  reference: string,
  dependencies: TabCloseDependencies
): Promise<TabClose> => {
  const newPids = await agentPidsIn(targetId, title, reference, dependencies)
  if (newPids.length > 0) return { outcome: 'in-use' }
  return closeTab(targetId, title, reference, dependencies)
}
