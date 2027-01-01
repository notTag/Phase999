import { readFileSync } from 'node:fs'

import ts from 'typescript'
import { expect, it, vi } from 'vitest'

import { webBridge } from '../src/services/webBridge'
import type { Phase999Bridge } from '../src/shared/bridgeApi'

const preloadSource = readFileSync('electron/preload.cts', 'utf8')

const loadDesktopBridge = (ipcRenderer: object = {}): Phase999Bridge => {
  const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  const { outputText } = ts.transpileModule(preloadSource, { compilerOptions })
  const exposeInMainWorld = vi.fn()
  const requireElectron = () => ({ contextBridge: { exposeInMainWorld }, ipcRenderer })
  new Function('require', 'exports', outputText)(requireElectron, {})
  return exposeInMainWorld.mock.calls[0][1]
}

const argumentCounts = (bridge: object): [string, number][] =>
  Object.entries(bridge).flatMap(([name, method]) => (typeof method === 'function' ? [[name, method.length]] : []))

it('passes on every argument the web bridge does', () => {
  const desktopCounts = new Map(argumentCounts(loadDesktopBridge()))
  const droppingArguments = argumentCounts(webBridge).filter(([name, count]) => (desktopCounts.get(name) ?? count) < count)

  expect(droppingArguments.map(([name]) => name)).toEqual([])
})

const bridgeRejectingWith = (message: string) =>
  loadDesktopBridge({ invoke: vi.fn().mockRejectedValue(new Error(message)) })

it.each([
  ['a call with a plain payload', (bridge: Phase999Bridge) => bridge.listTrash('/repo')],
  ['a call without a payload', (bridge: Phase999Bridge) => bridge.getProjectState()],
  ['a call with raw arguments', (bridge: Phase999Bridge) => bridge.releaseStatus('/repo')]
])('removes the Electron prefix when %s fails', async (_name, call) => {
  const bridge = bridgeRejectingWith("Error invoking remote method 'any:channel': Error: Disk full")

  await expect(call(bridge)).rejects.toThrow(/^Disk full$/)
})

it.each([
  ['without "Error:"', "Error invoking remote method 'ticket:save': Disk full", 'Disk full'],
  ['of another error type', "Error invoking remote method 'ticket:save': TypeError: Bad id", 'TypeError: Bad id'],
  ['over several lines', "Error invoking remote method 'ticket:save': Error: Disk full\nFree some space", 'Disk full\nFree some space'],
  [
    'that only mentions the prefix later',
    "Agent log: Error invoking remote method 'ticket:save': Error: Disk full",
    "Agent log: Error invoking remote method 'ticket:save': Error: Disk full"
  ]
])('keeps the message of a failed call %s', async (_name, rejected, shown) => {
  const failure = await bridgeRejectingWith(rejected).getProjectState().catch((error: unknown) => error)

  expect(failure).toEqual(new Error(shown))
})

it('passes raw arguments on unchanged', async () => {
  const invoke = vi.fn().mockResolvedValue(undefined)
  const bridge = loadDesktopBridge({ invoke })
  const bytes = new Uint8Array([1, 2, 3])

  await bridge.findInPage('word', false, true)
  await bridge.saveTicketImageBytes('ticket', bytes, 'a.png', 'image/png')

  expect(invoke).toHaveBeenNthCalledWith(1, 'page-find:search', 'word', false, true)
  expect(invoke.mock.calls[1][1].bytes).toBe(bytes)
})

it('sends no payload argument when there is none', async () => {
  const invoke = vi.fn().mockResolvedValue(undefined)

  await loadDesktopBridge({ invoke }).getProjectState()

  expect(invoke.mock.calls).toEqual([['project-state:get']])
})

it('calls ipcRenderer.invoke in one place only', () => {
  expect(preloadSource.split('ipcRenderer.invoke').length - 1).toBe(1)
})
