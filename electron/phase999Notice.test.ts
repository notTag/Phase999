import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { canOpenBoardAfterNotice, PHASE999_RELEASE_URL } from './phase999Notice'

let applicationSupport: string

beforeEach(() => {
  applicationSupport = mkdtempSync(path.join(os.tmpdir(), 'phase999-notice-'))
})

afterEach(() => rmSync(applicationSupport, { recursive: true, force: true }))

const showNotice = async (response: number, openExternal = vi.fn(async () => undefined)) => {
  const showMessageBox = vi.fn(async (_options: Electron.MessageBoxOptions) => ({ response }))
  const userDataPath = path.join(applicationSupport, 'Project999')
  const canOpenBoard = await canOpenBoardAfterNotice({ userDataPath, showMessageBox, openExternal })
  return { canOpenBoard, openExternal, notice: showMessageBox.mock.calls[0][0] }
}

const writePhase999Database = (content: string) => {
  mkdirSync(path.join(applicationSupport, 'Phase999'))
  writeFileSync(path.join(applicationSupport, 'Phase999', 'phase999.sqlite'), content)
}

it('opens the Phase999 release and then the board on Download', async () => {
  const { canOpenBoard, openExternal, notice } = await showNotice(0)
  expect(notice).toMatchObject({ message: 'Project999 is now Phase999', defaultId: 0, cancelId: 1 })
  expect(openExternal).toHaveBeenCalledWith(PHASE999_RELEASE_URL)
  expect(canOpenBoard).toBe(true)
})

it('opens only the board on Later', async () => {
  const { canOpenBoard, openExternal } = await showNotice(1)
  expect(openExternal).not.toHaveBeenCalled()
  expect(canOpenBoard).toBe(true)
})

it('still opens the board when no browser can open the release', async () => {
  const { canOpenBoard } = await showNotice(0, vi.fn(async () => Promise.reject(new Error('no browser'))))
  expect(canOpenBoard).toBe(true)
})

it('keeps the board closed once Phase999 has the data', async () => {
  writePhase999Database('data')
  const { canOpenBoard, openExternal, notice } = await showNotice(0)
  expect(notice).toMatchObject({ message: 'Your data has moved to Phase999', buttons: ['Quit'] })
  expect(openExternal).not.toHaveBeenCalled()
  expect(canOpenBoard).toBe(false)
})

it('treats an empty Phase999 database as not moved', async () => {
  writePhase999Database('')
  const { canOpenBoard } = await showNotice(1)
  expect(canOpenBoard).toBe(true)
})
