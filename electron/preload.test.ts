import { readFileSync } from 'node:fs'

import ts from 'typescript'
import { expect, it, vi } from 'vitest'

import { webBridge } from '../src/services/webBridge'

const loadDesktopBridge = (): object => {
  const source = readFileSync('electron/preload.cts', 'utf8')
  const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  const { outputText } = ts.transpileModule(source, { compilerOptions })
  const exposeInMainWorld = vi.fn()
  const requireElectron = () => ({ contextBridge: { exposeInMainWorld }, ipcRenderer: {} })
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
